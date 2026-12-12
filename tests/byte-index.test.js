import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {ByteLineIndex,blobSource,FILE_LIMIT,RECORD_LIMIT,CHUNK_SIZE} from '../src/byte-index.js';

const encoder=new TextEncoder();
const bytes=value=>typeof value==='string'?encoder.encode(value):value;
function input(data,{identity='same',version=1,reads=[]}={}){
 const raw=bytes(data);
 return {size:raw.length,identity,lastModified:version,async read(offset,length){
  reads.push([offset,length]);
  return raw.subarray(offset,offset+length);
 }};
}
function concat(...parts){
 const chunks=parts.map(bytes),result=new Uint8Array(chunks.reduce((n,b)=>n+b.length,0));
 let offset=0;
 for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
 return result;
}

test('byte indexing retains original JSON line text across BOM, CRLF, Unicode chunk splits and blank lines',async()=>{
 const index=new ByteLineIndex({chunkSize:5});
 const result=await index.open(blobSource(new Blob(['\uFEFF{"字段":"🙂"}\r\n \n bad \r\n[12]'])));
 assert.deepEqual([result.count,result.valid],[3,2]);
 const page=await index.page();
 assert.deepEqual(page.rows.map(x=>[x.line,x.valid]),[[1,true],[3,false],[4,true]]);
 assert.equal((await index.detail(1)).raw,'{"字段":"🙂"}');
 assert.equal((await index.detail(3)).raw,' bad ');
 assert.equal(await index.detail(2),undefined);
 assert.equal((await index.detail(4)).raw,'[12]');
 assert.equal(await (await index.export()).text(),'{"字段":"🙂"}\r\n bad \r\n[12]');
});

test('empty and blank files retain physical line semantics and never ask for an out-of-bounds read',async()=>{
 const idx=new ByteLineIndex();
 const none=[];
 assert.deepEqual(await idx.open(input('',{reads:none})),{mode:'open',addedBytes:0,count:0,valid:0,bytesRead:0});
 assert.equal(none.length,0);
 assert.deepEqual(await idx.page({page:999,tail:true}),{count:0,page:1,rows:[]});
 await idx.update(input('\r\n \n', {version:2}));
 assert.equal(idx.count,0);
 await idx.update(input('\r\n \nnull\n', {version:3}));
 assert.equal((await idx.detail(3)).raw,'null');
});

test('incremental growth repairs an invalid unterminated UTF-8 line without duplicating an existing row',async()=>{
 const prefix='{"stable":true}\n';
 const emoji=encoder.encode('🙂');
 const old=concat(prefix,'{"msg":"',emoji.subarray(0,2));
 const now=concat(old,emoji.subarray(2),'"}\r\n{"second":true}\n');
 const idx=new ByteLineIndex({chunkSize:3});
 const init=await idx.open(input(old));
 assert.deepEqual([init.count,init.valid],[2,1]);
 assert.equal((await idx.detail(2)).valid,false);
 const result=await idx.update(input(now,{version:2}));
 assert.deepEqual([result.mode,result.count,result.valid,result.addedBytes],['append',3,3,now.length-old.length]);
 assert.equal((await idx.detail(2)).raw,'{"msg":"🙂"}');
 assert.equal((await idx.detail(3)).raw,'{"second":true}');
 assert.equal((await idx.page()).rows.filter(r=>r.line===2).length,1);
});

test('append reads anchors and recent tail but does not reread stable source middle, including a repeated search',async()=>{
 const line='{"msg":"a" ,"tag":"needle"}\n';
 const old=line.repeat(1900);
 const updated=old+'{"tag":"NEEDLE"}\n';
 const idx=new ByteLineIndex({chunkSize:1024});
 await idx.open(input(old));
 assert.equal((await idx.page({query:'needle',tail:true})).count,1900);
 const reads=[];
 const result=await idx.update(input(updated,{reads,version:2}));
 assert.equal(result.mode,'append');
 assert.equal(result.addedBytes,updated.length-old.length);
 assert.ok(result.bytesRead<14*1024,JSON.stringify(result));
 const page=await idx.page({query:'needle',tail:true});
 assert.equal(page.count,1901);
 assert.equal(page.page,20);
 assert.equal(page.rows[0].line,1901);
 assert.ok(reads.every(([offset])=>offset===0||offset>=old.length-4096));
});

test('same-size rewrite, anchor mismatch on growth, truncation and rotation rebuild',async()=>{
 const idx=new ByteLineIndex();
 await idx.open(input('{"a":1}\n'));
 for(const [raw,options,mode] of [
  ['{"a":1}\n',{},'unchanged'],
  ['{"a":2}\n',{},'rebuild'],
  ['{"a":3}\n{"b":4}\n',{version:2},'rebuild'],
  ['true',{version:3},'rebuild'],
  ['false',{identity:'other',version:4},'rebuild'],
 ]){
  assert.equal((await idx.update(input(raw,options))).mode,mode,raw);
  assert.equal((await idx.detail(1)).raw,raw.split('\n')[0]);
 }
});

test('very long and too deeply nested lines are isolated; later rows still work and full raw export is preserved',async()=>{
 const oversized='"'+ 'z'.repeat(RECORD_LIMIT)+'needle"';
 const deep='['.repeat(129)+'true'+']'.repeat(129);
 const idx=new ByteLineIndex({chunkSize:512*1024});
 await idx.open(input(oversized+'\n'+deep+'\ntrue'));
 const page=await idx.page({status:'errors'});
 assert.deepEqual(page.rows.map(r=>r.line),[1,2]);
 assert.equal((await idx.detail(1)).raw.length,240);
 assert.equal((await idx.detail(1)).truncated,true);
 assert.equal((await idx.detail(1)).issue,'size');
 assert.equal((await idx.detail(2)).issue,'depth');
 assert.match((await idx.detail(2)).error,/128/);
 assert.equal((await idx.page({query:'needle'})).rows[0].line,1);
 assert.equal((await idx.detail(3)).valid,true);
 assert.equal((await idx.detail(1)).issue,'size');
 assert.equal((await idx.detail(2)).issue,'depth');
 assert.equal(await (await idx.export()).text(),oversized+'\n'+deep+'\ntrue');
});

test('short reads are rejected and an append failure preserves the previous index',async()=>{
 const idx=new ByteLineIndex({chunkSize:4});
 await idx.open(input('true\nnull'));
 await assert.rejects(idx.update({
  ...input('true\nnull\nfalse\n',{version:2}),
  async read(offset,length){return bytes('true\nnull\nfalse\n').subarray(offset,offset+length-(offset>=9?1:0));}
 }),/内容已变化/);
 assert.equal(idx.count,2);
 assert.equal((await idx.detail(2)).raw,'null');
 await assert.rejects(idx.open({size:FILE_LIMIT+1,read(){throw Error('must not read');}}),/2 GiB/);
});

test('worker sends early first page and answers detail while later native ranges are still held', {timeout:15_000},async(t)=>{
 const url=new URL('../src/reader.worker.js',import.meta.url).href;
 const worker=new Worker(`
 const {parentPort}=require('node:worker_threads');
 global.self=global;global.postMessage=data=>parentPort.postMessage(data);
 const ready=import(${JSON.stringify(url)});
 parentPort.on('message',data=>ready.then(()=>global.onmessage({data})));
 `,{eval:true});
 t.after(()=>worker.terminate());
 const file=bytes('{"record":"'+ 'a'.repeat(140)+'"}\n');
 const raw=new Uint8Array(Math.ceil((CHUNK_SIZE+4000)/file.length)*file.length);
 for(let offset=0;offset<raw.length;offset+=file.length)raw.set(file,offset);
 const src={id:'selected-sample',identity:'test',size:raw.length,lastModified:1};
 let delayed=null,gotDetail=false,gotPartial=false;
 const finished=new Promise((resolve,reject)=>{
  worker.once('error',reject);
  worker.on('message',m=>{
   try{
    if(m.type==='read-range'){
     assert.equal(m.source.id,src.id);
     assert.ok(m.length<=CHUNK_SIZE);
     if(!gotDetail&&m.offset>=CHUNK_SIZE){delayed=m;return;}
     answer(m);
    }
    if(m.type==='partial'){
     assert.equal(m.rows.length,100);gotPartial=true;
     worker.postMessage({type:'detail',id:9,line:2});
    }
    if(m.type==='detail'){
     assert.equal(m.id,9);assert.equal(m.row.line,2);assert.ok(gotPartial);
     gotDetail=true;if(delayed)answer(delayed);
    }
    if(m.type==='error')reject(Error(m.message));
    if(m.type==='loaded'){
     assert.ok(gotPartial&&gotDetail);
     assert.equal(m.count,raw.length/file.length);
     assert.equal(m.mode,'open');resolve();
    }
   }catch(e){reject(e);}
  });
 });
 function answer(m){worker.postMessage({type:'range-result',requestId:m.requestId,bytes:raw.slice(m.offset,m.offset+m.length)});}
 worker.postMessage({type:'load',source:src});
 await finished;
});

test('a line jump finds its unfiltered page by physical line, excluding blanks',async()=>{
 const source=blobSource(new Blob([Array.from({length:201},(_,i)=>i===50?'':JSON.stringify({i})).join('\n')]));
 const index=new ByteLineIndex();
 await index.open(source);
 const page=await index.pageForLine(102);
 assert.equal(page.page,2);
 assert.equal(page.count,200);
 assert.equal(page.rows[0].line,102);
 assert.equal(await index.pageForLine(51),null);
 assert.equal(await index.pageForLine(202),null);
});

test('a line jump stays in the path-filtered list and rejects nonmatching rows',async()=>{
 const index=new ByteLineIndex();
 const lines=Array.from({length:206},(_,i)=>i%2===0?JSON.stringify({value:i}):'{}');
 await index.open(input(lines.join('\n')));
 const result=await index.pageForLine(201,'/value');
 assert.equal(result.page,2);
 assert.equal(result.count,103);
 assert.equal(result.rows[0].line,201);
 assert.equal(result.rows[0].pathPreview,'200');
 assert.deepEqual(await index.pageForLine(202,'/value'),{filtered:true});
 assert.equal(await index.pageForLine(207,'/value'),null);
});

test('record paths combine with search and export while preview retains exact JSON literals',async()=>{
 const idx=new ByteLineIndex({chunkSize:16});
 const raw='{"data":{"items":[{"id":9007199254740993}]},"label":"keep"}\n{"data":{"items":[{"id":null}]},"label":"discard"}\n{"data":{"items":[{"other":5}]}}\n{broken\n{"a/b":{"~key":false}}\n';
 await idx.open(input(raw));
 assert.equal((await idx.page()).count,5);
 const path='/data/items/0/id';
 const result=await idx.page({path});
 assert.deepEqual(result.rows.map(row=>[row.line,row.pathPreview]),[[1,'9007199254740993'],[2,'null']]);
 assert.deepEqual((await idx.page({path,query:'KEEP'})).rows.map(row=>row.line),[1]);
 assert.equal((await idx.page({path,status:'errors'})).count,0);
 assert.equal((await idx.page({path:'/data/items/00/id'})).count,0);
 assert.equal((await idx.page({path:'/data/items/length'})).count,0);
 assert.equal((await idx.page({path:'/__proto__'})).count,0);
 assert.equal((await idx.page({path:'/a~1b/~0key'})).rows[0].pathPreview,'false');
 assert.equal(await (await idx.export({path,query:'KEEP'})).text(),raw.split('\n')[0]+'\n');
 assert.equal((await idx.detail(1)).raw,raw.split('\n')[0]);
 await assert.rejects(idx.page({path:'/a~2b'}),/JSON Pointer/);
});

test('an active path match updates when follow mode completes a previously invalid row',async()=>{
 const idx=new ByteLineIndex({chunkSize:7});
 const prefix='{"got":0}\n{"got":{"n":2}}\n{"got":';
 await idx.open(input(prefix));
 assert.equal((await idx.page({path:'/got'})).count,2);
 await idx.update(input(prefix+'false}\n{"else":1}\n',{version:2}));
 const result=await idx.page({path:'/got'});
 assert.equal(result.count,3);
 assert.equal(result.rows.at(-1).pathPreview,'false');
});

test('filtered export preserves selected source bytes and distinguishes malformed UTF-8 from bad JSON',async()=>{
 const good=Buffer.from('\uFEFF{"msg":"first"}\r\n');
 const broken=Buffer.concat([Buffer.from('{"msg":"'),Buffer.from([0xe9]),Buffer.from('"}\r\n')]);
 const invalid=Buffer.from('bad JSON\n');
 const last=Buffer.from('{"msg":"last"}');
 const data=Buffer.concat([good,Buffer.from('\r\n'),broken,invalid,last]);
 const idx=new ByteLineIndex({chunkSize:5});
 await idx.open(blobSource(new Blob([data])));
 assert.equal((await idx.detail(3)).issue,'encoding');
 assert.equal((await idx.detail(3)).valid,false);
 assert.equal((await idx.detail(4)).issue,undefined);
 assert.deepEqual(Buffer.from(await (await idx.export()).arrayBuffer()),Buffer.concat([good,broken,invalid,last]));
 assert.deepEqual(Buffer.from(await (await idx.export({status:'errors'})).arrayBuffer()),Buffer.concat([broken,invalid]));
});

test('search accepts displayed escaped keys and values while retaining literal raw searches',async()=>{
 const raw=String.raw`{"\u7ea7\u522b":"WARNING","message":"\u8d85\u65f6","emoji":"\ud83d\ude42","q":"\"quoted\""}`;
 const idx=new ByteLineIndex({chunkSize:7});
 await idx.open(blobSource(new Blob([raw,'\n',String.raw`{"message":"literal \\u8d85\\u65f6"}`])));
 for(const query of ['级别','超时','🙂','"quoted"']){
  const result=await idx.page({query});
  assert.deepEqual(result.rows.map(x=>x.line),[1],query);
  assert.equal(await (await idx.export({query})).text(),raw+'\n');
 }
 assert.equal((await idx.page({query:String.raw`\u8d85\u65f6`})).rows[0].line,1);
});

test('exact follow discards cached matches when a file is rewritten in the middle and also grows',async()=>{
 const padding='{"tag":"padding"}\n'.repeat(700);
 const before=padding+'{"tag":"OLD"}\n'+padding;
 const after=padding+'{"tag":"NEW"}\n'+padding+'{"tag":"append"}\n';
 const idx=new ByteLineIndex();
 await idx.open(input(before));
 assert.equal((await idx.page({query:'NEW'})).count,0);
 assert.equal((await idx.update(input(after,{version:2}),{forceRebuild:true})).mode,'rebuild');
 const matches=await idx.page({query:'NEW'});
 assert.equal(matches.count,1);
 assert.equal(matches.rows[0].line,701);
 assert.equal(await (await idx.export({query:'NEW'})).text(),'{"tag":"NEW"}\n');
});
