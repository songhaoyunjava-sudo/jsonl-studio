import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeJson as parse,formatJson,findPointer,diffJson,MAX_INPUT} from '../src/json-analysis.js';
test('format and compact preserve arbitrarily large integers, decimal and exponent text',()=>{
 const raw='{"id":9223372036854775807,"value":0.1234567890123456789,"big":1e999}';
 assert.equal(formatJson(parse(raw).root,{compact:true}),raw);
 assert.equal(formatJson(parse(raw).root,{sort:true,compact:true}),'{"big":1e999,"id":9223372036854775807,"value":0.1234567890123456789}');
});
test('strict syntax and line/column are reported',()=>{
 for(const bad of ['[1,]','{"x":01}','{"x":1,}','{"x":NaN}','true false','"\\x"','"\\u0Q42"','"a\nb"','\u00a0[]'])assert.throws(()=>parse(bad),SyntaxError);
 assert.throws(()=>parse('{\r\n  "a": 1,\r\n  }'),{line:3,column:3});
});
test('primitives, UTF-8 BOM, CRLF, empty containers and strings are accepted',()=>{
 for(const raw of ['null','false','true','"你好"','[]','{}','-0','-1.2E+9'])assert.equal(formatJson(parse('\uFEFF\r\n'+raw).root,{compact:true}),raw);
 assert.doesNotThrow(()=>parse('"'+ 'a'.repeat(1500000)+'"'));
});
test('JSON Pointer supports escaped, empty and hostile-looking keys without treating them as properties',()=>{
 const {root}=parse('{"a/b":{"~key":[0,{"":42}]},"__proto__":{"ok":true}}');
 assert.equal(findPointer(root,'/a~1b/~0key/1/').raw,'42');
 assert.equal(findPointer(root,'/__proto__/ok').raw,'true');
 assert.equal(findPointer(root,''),root);
 for(const path of ['a','/~9','/missing','/a~1b/~0key/01'])assert.throws(()=>findPointer(root,path));
});
test('duplicate keys survive formatting but cannot yield ambiguous comparison or extraction',()=>{
 const raw='{"x":1,"\\u0078":2}'; const doc=parse(raw);
 assert.equal(doc.duplicates,1);assert.equal(formatJson(doc.root,{compact:true}),raw);
 assert.throws(()=>diffJson(doc,doc),/重复键/);assert.throws(()=>findPointer(doc.root,'/x'),/重复键/);
});
test('diff compares object keys, decoded strings and array indices while conserving numeric literals',()=>{
 const a=parse('{"a/b":[1,2],"value":9223372036854775807,"remove":true,"key":"\\u0041"}');
 const b=parse('{"key":"A","value":9223372036854775808,"a/b":[1,3,4],"new":null}');
 assert.deepEqual(diffJson(a,b).changes.map(c=>[c.type,c.path]),[['changed','/a~1b/1'],['added','/a~1b/2'],['changed','/value'],['removed','/remove'],['added','/new']]);
 assert.equal(diffJson(a,b,1).count,5);
 assert.equal(diffJson(parse('{"a":2,"b":3}'),parse('{"b":3,"a":2}')).count,0);
});
test('size, depth and node count fail gracefully',()=>{
 assert.throws(()=>parse(' '.repeat(MAX_INPUT+1)),/限制/);
 assert.throws(()=>parse('['.repeat(129)+'0'+']'.repeat(129)),/128/);
 assert.throws(()=>parse('['+'0,'.repeat(100000)+'0]'),/100,000/);
});

test('16 MiB analysis loads into a session and exports complete unrounded JSON without cloning AST',async()=>{
 const {makeAnalysisSession,INPUT_PREVIEW,OUTPUT_PREVIEW}=await import('../src/json-analysis.worker.js');
 const run=makeAnalysisSession();
 const prefix='{"payload":"',suffix='","id":9223372036854775807}';
 const file=new Blob([prefix,'x'.repeat(MAX_INPUT-prefix.length-suffix.length),suffix]);
 assert.equal(file.size,16*1024*1024);
 const analysis=await run('run',{left:file});
 assert.equal(analysis.analysisError,undefined);
 assert.equal(analysis.leftPreview.text.length,INPUT_PREVIEW);
 assert.equal(analysis.leftPreview.truncated,true);
 assert.equal(analysis.count,3);
 assert.equal(analysis.root.childrenCount,2);
 assert.equal(Object.hasOwn(analysis.root,'children'),false);
 const children=await run('children',{id:analysis.root.id});
 assert.equal(children[1].preview,'9223372036854775807');
 assert.equal((await run('pick',{id:children[1].id})).path,'/id');
 const preview=await run('formatPreview',{options:{compact:true}});
 assert.equal(preview.text.length,OUTPUT_PREVIEW);
 assert.equal(preview.truncated,true);
 const output=await run('download',{options:{compact:true}});
 assert.equal(output.size,file.size);
 assert.equal(await output.slice(-suffix.length).text(),suffix);
});
test('worker pages tree, keeps stable handles, escapes paths and rejects duplicate extraction',async()=>{
 const {makeAnalysisSession}=await import('../src/json-analysis.worker.js');
 const run=makeAnalysisSession();
 const {root}=await run('run',{left:JSON.stringify({items:Array.from({length:100},(_,i)=>i),'a/b':{'~':true}})});
 const kids=await run('children',{id:root.id});
 const array=kids[0], obj=kids[1];
 const page=await run('children',{id:array.id,offset:40});
 assert.equal(page.length,40);
 assert.equal(page[0].label,'40');
 assert.equal((await run('children',{id:array.id,offset:40}))[0].id,page[0].id);
 const leaf=(await run('children',{id:obj.id}))[0];
 assert.equal((await run('pick',{id:leaf.id})).path,'/a~1b/~0');
 assert.equal(await run('copyNode',{path:'/items/99'}),'99');
 const duplicate=await run('run',{left:'{"x":1,"x":2}'});
 await assert.rejects(run('pick',{id:(await run('children',{id:duplicate.root.id}))[0].id}),/重复键/);
});
test('worker guards file sizes, malformed bytes, bounded diff previews and long paths',async()=>{
 const {makeAnalysisSession}=await import('../src/json-analysis.worker.js');
 const run=makeAnalysisSession();
 assert.match((await run('run',{left:new Blob([' '.repeat(MAX_INPUT+1)])})).analysisError.message,/16 MiB/);
 assert.match((await run('run',{left:new Blob([Uint8Array.from([0xff])])})).analysisError.message,/UTF-8/);
 const key='a'.repeat(20000);
 const result=await run('run',{mode:'compare',left:JSON.stringify({[key]:'a'.repeat(20000)}),right:JSON.stringify({[key]:'b'.repeat(20000)})});
 assert.equal(result.result.count,1);
 assert.equal(result.result.changes[0].path.length,512);
 assert.equal(result.result.changes[0].pathTruncated,true);
 const detail=await run('diffDetail',{id:0});
 assert.equal(detail.left.text.length,4096);
 assert.equal(detail.left.truncated,true);
});

test('worker transport accepts a file-shaped Blob and returns a compact protocol response',async(t)=>{
 const {Worker}=await import('node:worker_threads');
 const workerURL=new URL('../src/json-analysis.worker.js',import.meta.url).href;
 const harness=`
  const {parentPort,workerData}=require('node:worker_threads');
  globalThis.self={postMessage:value=>parentPort.postMessage(value)};
  import(workerData).then(()=>parentPort.on('message',data=>self.onmessage({data}))).catch(error=>{throw error;});
 `;
 const worker=new Worker(harness,{eval:true,workerData:workerURL});
 t.after(()=>worker.terminate());
 const result=await new Promise((resolve,reject)=>{
  worker.once('message',resolve);worker.once('error',reject);
  worker.postMessage({id:17,action:'run',payload:{left:new Blob(['{"id":9223372036854775807}'])}});
 });
 assert.equal(result.id,17);
 assert.equal(result.result.count,2);
 assert.equal(result.result.root.childrenCount,1);
 assert.equal(result.result.analysisError,undefined);
});

test('comparison pages all differences beyond the initial 500 and binds details to the visible page',async()=>{
 const {makeAnalysisSession}=await import('../src/json-analysis.worker.js');
 const run=makeAnalysisSession();
 const first=await run('run',{mode:'compare',left:JSON.stringify(Array(650).fill(0)),right:JSON.stringify(Array(650).fill(1))});
 assert.deepEqual([first.result.count,first.result.offset,first.result.changes.length],[650,0,500]);
 const second=await run('diffPage',{offset:500});
 assert.deepEqual([second.count,second.offset,second.changes.length],[650,500,150]);
 assert.deepEqual(second.changes.at(-1),{id:649,type:'changed',path:'/649',pathTruncated:false,left:'0',right:'1'});
 assert.equal((await run('diffDetail',{id:649})).right.text,'1');
 await assert.rejects(run('diffDetail',{id:0}),/失效/);
 const back=await run('diffPage',{offset:0});
 assert.equal(back.changes[0].path,'/0');
 assert.equal((await run('diffDetail',{id:0})).left.text,'0');
});
