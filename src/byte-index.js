// Index exactly one source as fixed-width byte ranges, not a table of decoded bodies.
import {parseLine,summarize} from './core.js';
import {hasRecordPath,previewRecordPath,recordPathSegments} from './record-path.js';

export const FILE_LIMIT=2*1024**3;
export const RECORD_LIMIT=2*1024**2;
export const ROW_LIMIT=10_000_000;
export const EXPORT_LIMIT=128*1024**2;
export const CHUNK_SIZE=4*1024**2;
const BLOCK=65_536, ANCHOR=4*1024, DEPTH=128, PAGE_SIZE=100;
const VALID=1, TOO_LONG=2, TOO_DEEP=4;
const decoder=new TextDecoder('utf-8',{ignoreBOM:true});
const sameBytes=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);

class PackedRows {
 constructor(){this.length=0;this.blocks=[];}
 set(index,start,end,line,flag){
  const block=index>>>16, offset=(index&0xffff)*4;
  const words=this.blocks[block]??=(new Uint32Array(BLOCK*4));
  words[offset]=start;words[offset+1]=end;words[offset+2]=line;words[offset+3]=flag;
 }
 add(start,end,line,flag){this.set(this.length++,start,end,line,flag);}
 get(index,field){return this.blocks[index>>>16][(index&0xffff)*4+field];}
 truncate(length){
  this.length=length;
  this.blocks.length=Math.ceil(length/BLOCK);
 }
}
class PackedMatches {
 constructor(){this.length=0;this.blocks=[];}
 add(index){const i=this.length++;(this.blocks[i>>>16]??=new Uint32Array(BLOCK))[i&0xffff]=index;}
 get(index){return this.blocks[index>>>16][index&0xffff];}
 lowerBound(row){
  let lo=0,hi=this.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(this.get(m)<row)lo=m+1;else hi=m;}
  return lo;
 }
 trimFrom(row){
  this.length=this.lowerBound(row);this.blocks.length=Math.ceil(this.length/BLOCK);
 }
}
function tooDeep(text) {
 if(text.length<2*DEPTH)return false;
 let depth=0,quoted=false,escaped=false,escapeAt=-1;
 const chars=/["\\{}\[\]]/g;
 for(let match;(match=chars.exec(text));){
  if(escaped){
   escaped=false;
   if(match.index===escapeAt+1)continue;
  }
  const ch=match[0];
  if(quoted){
   if(ch==='\\'){escaped=true;escapeAt=match.index;}
   else if(ch==='"')quoted=false;
  } else if(ch==='"')quoted=true;
  else if(ch==='{'||ch==='['){if(++depth>DEPTH)return true;}
  else if(ch==='}'||ch===']')depth--;
 }
 return false;
}
function classify(bytes,length,line){
 if(length>RECORD_LIMIT)return TOO_LONG;
 const text=decoder.decode(bytes);
 if(!text.trim())return null;
 if(tooDeep(text))return TOO_DEEP;
 try{return parseLine(text,line)?.valid?VALID:0;}
 catch{return TOO_LONG;}
}
function strip(text,line){
 return (line===1?text.replace(/^\uFEFF/,''):text).replace(/\r$/,'');
}
function oversizeError(flag){
 return flag&TOO_LONG?'单行超过 2 MiB；只显示开头':flag&TOO_DEEP?'JSON 嵌套超过 128 层':'';
}
function checkSource(source){
 if(!source||!Number.isSafeInteger(source.size)||source.size<0||source.size>FILE_LIMIT)
  throw new Error('文件最大支持 2 GiB');
 if(typeof source.read!=='function')throw new Error('缺少文件读取接口');
}

export function blobSource(blob){
 return {
  size:blob.size,lastModified:blob.lastModified??0,identity:blob.name??'',
  async read(offset,length){return new Uint8Array(await blob.slice(offset,offset+length).arrayBuffer());}
 };
}

export class ByteLineIndex {
 constructor({chunkSize=CHUNK_SIZE}={}){
  if(!Number.isInteger(chunkSize)||chunkSize<1||chunkSize>CHUNK_SIZE)throw new Error('无效的分块大小');
  this.chunkSize=chunkSize;
  this.table=new PackedRows();
  this.valid=0;this.completeLines=0;this.unfinished=-1;
  this.size=0;this.source=null;this.firstAnchor=new Uint8Array();this.lastAnchor=new Uint8Array();
  this.bytesRead=0;this.cache=null;
 }
 get count(){return this.table.length;}
 async read(source,offset,length){
  if(length===0)return new Uint8Array();
  let bytes=await source.read(offset,length);
  if(bytes instanceof ArrayBuffer)bytes=new Uint8Array(bytes);
  if(!(bytes instanceof Uint8Array)||bytes.length!==length)throw new Error('文件内容已变化，请重新读取');
  this.bytesRead+=length;
  return bytes;
 }
 add(start,end,line,flag){
  if(flag===null)return;
  if(this.count>=ROW_LIMIT)throw new Error('文件超过 1,000 万条非空记录的索引上限');
  this.table.add(start,end,line,flag);
  if(flag&VALID)this.valid++;
 }
 async scan(source,from,progress,partial){
  // At most one input chunk and one bounded cross-chunk record buffer.
  const retained=new Uint8Array(RECORD_LIMIT);
  let start=from,stored=0,split=false,wrotePartial=false;
  for(let offset=from;offset<source.size;){
   const amount=Math.min(this.chunkSize,source.size-offset);
   const chunk=await this.read(source,offset,amount);
   let p=0,end;
   while((end=chunk.indexOf(10,p))!==-1){
    let bytes=chunk.subarray(p,end);
    if(split){
     const take=Math.min(bytes.length,RECORD_LIMIT-stored);
     retained.set(bytes.subarray(0,take),stored);
     stored+=take;bytes=retained.subarray(0,stored);
    }
    const endOffset=offset+end;
    this.add(start,endOffset,++this.completeLines,classify(bytes,endOffset-start,this.completeLines));
    start=endOffset+1;split=false;stored=0;p=end+1;
   }
   if(p<chunk.length){
    const take=Math.min(chunk.length-p,RECORD_LIMIT-stored);
    retained.set(chunk.subarray(p,p+take),stored);stored+=take;split=true;
   }
   offset+=amount;
   const percent=Math.min(99,Math.floor(offset/Math.max(1,source.size)*100));
   progress?.(percent);
   if(partial&&!wrotePartial&&this.count>=PAGE_SIZE){
    wrotePartial=true;
    await partial(percent);
   }
  }
  this.unfinished=source.size>start?start:-1;
  if(this.unfinished>=0)this.add(start,source.size,this.completeLines+1,
   classify(retained.subarray(0,stored),source.size-start,this.completeLines+1));
 }
 async capture(source,first){
  const len=Math.min(ANCHOR,source.size);
  const head=first?.length===len?first.slice():await this.read(source,0,len);
  const tail=source.size===len?head:await this.read(source,source.size-len,len);
  this.firstAnchor=head;this.lastAnchor=tail;
 }
 async open(source,{progress,partial}={}){
  checkSource(source);
  this.table=new PackedRows();this.valid=0;this.completeLines=0;this.unfinished=-1;this.cache=null;
  this.source=source;this.size=source.size;this.bytesRead=0;
  await this.scan(source,0,progress,partial);
  await this.capture(source);
  return this.metrics('open',source.size);
 }
 metrics(mode,addedBytes){return {mode,addedBytes,bytesRead:this.bytesRead,count:this.count,valid:this.valid};}
 async update(source,{progress}={}){
  checkSource(source);
  if(!this.source)return this.open(source,{progress});
  this.bytesRead=0;
  const old=this.source,oldSize=this.size;
  const sameIdentity=old.identity===source.identity;
  if(sameIdentity&&source.size===oldSize&&old.lastModified===source.lastModified&&old.revision===source.revision){
   // For updated descriptors, check anchors even if the browser's mtime granularity coalesced.
   const head=await this.read(source,0,this.firstAnchor.length);
   const tail=oldSize<=ANCHOR?head:await this.read(source,oldSize-this.lastAnchor.length,this.lastAnchor.length);
   if(sameBytes(head,this.firstAnchor)&&sameBytes(tail,this.lastAnchor)){
    this.source=source;
    return this.metrics('unchanged',0);
   }
   return this.rebuild(source,progress);
  }
  if(sameIdentity&&source.size>oldSize){
   const head=await this.read(source,0,this.firstAnchor.length);
   const tail=oldSize<=ANCHOR?head:await this.read(source,oldSize-this.lastAnchor.length,this.lastAnchor.length);
   if(sameBytes(head,this.firstAnchor)&&sameBytes(tail,this.lastAnchor)){
    const from=this.unfinished>=0?this.unfinished:oldSize;
    const saved={length:this.count,valid:this.valid,lines:this.completeLines,unfinished:this.unfinished};
    let oldLast;
    if(this.unfinished>=0&&this.count&&this.table.get(this.count-1,2)===this.completeLines+1){
     oldLast=[0,1,2,3].map(field=>this.table.get(this.count-1,field));
     this.table.truncate(this.count-1);
     if(oldLast[3]&VALID)this.valid--;
    }
    const stable=this.count;
    try{
     await this.scan(source,from,progress);
     await this.capture(source,head);
    }catch(error){
     if(oldLast)this.table.set(saved.length-1,...oldLast);
     this.table.truncate(saved.length);this.valid=saved.valid;this.completeLines=saved.lines;this.unfinished=saved.unfinished;
     throw error;
    }
    this.source=source;this.size=source.size;
    if(this.cache){this.cache.rows.trimFrom(stable);this.cache.next=Math.min(stable,this.cache.next);}
    return this.metrics('append',source.size-oldSize);
   }
  }
  return this.rebuild(source,progress);
 }
 async rebuild(source,progress){
  const priorReads=this.bytesRead;
  const next=new ByteLineIndex({chunkSize:this.chunkSize});
  await next.open(source,{progress});
  Object.assign(this,next);
  this.bytesRead+=priorReads;
  return this.metrics('rebuild',0);
 }
 indexOfLine(line){
  let lo=0,hi=this.count;
  while(lo<hi){const mid=(lo+hi)>>>1;if(this.table.get(mid,2)<line)lo=mid+1;else hi=mid;}
  return lo<this.count&&this.table.get(lo,2)===line?lo:-1;
 }
 async cursor(){
  // Sequential requests share one bounded window when scanning page/search rows.
  const source=this.source;
  let windowOffset=-1,window=new Uint8Array();
  return async (start,end)=>{
   const len=end-start;
   if(!len)return new Uint8Array();
   if(start<windowOffset||end>windowOffset+window.length){
    windowOffset=start;
    window=await this.read(source,start,Math.min(source.size-start,Math.max(len,this.chunkSize)));
   }
   return window.subarray(start-windowOffset,end-windowOffset);
  };
 }
 async row(index,readRange){
  const start=this.table.get(index,0),end=this.table.get(index,1);
  const line=this.table.get(index,2),flag=this.table.get(index,3),error=oversizeError(flag);
  const bytes=await readRange(start,flag&TOO_LONG?Math.min(start+240,end):end);
  const text=decoder.decode(bytes);
  if(error)return {line,raw:strip(text,line),valid:false,kind:'error',error,truncated:!!(flag&TOO_LONG)};
  return parseLine(text,line)??{line,raw:strip(text,line),valid:false,kind:'error',error:'文件内容已变化'};
 }
 async pageForLine(line,path='',cancelled){
  const index=this.indexOfLine(line);
  if(index<0)return null;
  const segments=recordPathSegments(path);
  if(!segments.length)return this.page({page:Math.floor(index/PAGE_SIZE)+1},cancelled);
  const row=await this.detail(line);
  if(!row?.valid||!hasRecordPath(row.raw,segments))return {filtered:true};
  const matches=await this.ensureMatches('','all',path,segments,cancelled);
  const position=matches.lowerBound(index);
  if(position>=matches.length||matches.get(position)!==index)return {filtered:true};
  return this.page({page:Math.floor(position/PAGE_SIZE)+1,path},cancelled);
 }
 async detail(line){
  const index=this.indexOfLine(line);
  if(index<0)return undefined;
  return this.row(index,(start,end)=>this.read(this.source,start,end-start));
 }
 async pageRows(indexes,segments=[]){
  const cursor=await this.cursor(),rows=[];
  for(const index of indexes){
   const row=await this.row(index,cursor);
   try{const summary=summarize(row);if(segments.length)summary.pathPreview=previewRecordPath(row.raw,segments);rows.push(summary);}
   catch{rows.push({...row,raw:undefined,preview:row.raw.slice(0,240),log:null});}
  }
  return rows;
 }
 async ensureMatches(query,status,path,segments,cancelled){
  if(!this.cache||this.cache.query!==query||this.cache.status!==status||this.cache.path!==path)
   this.cache={query,status,path,rows:new PackedMatches(),next:0};
  const c=this.cache;
  const cursor=await this.cursor();
  for(let index=c.next;index<this.count;index++){
   if(cancelled&&index%8192===0){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(cancelled())throw Object.assign(new Error('搜索已替换'),{name:'AbortError'});
   }
   const flag=this.table.get(index,3);
   if((segments.length&&!(flag&VALID))||(status!=='all'&&(status==='valid')!==!!(flag&VALID))){c.next=index+1;continue;}
   const start=this.table.get(index,0),end=this.table.get(index,1);
   if(flag&TOO_LONG){
    if(await this.findInOversize(start,end,query))c.rows.add(index);
   }else{
    const raw=strip(decoder.decode(await cursor(start,end)),this.table.get(index,2));
    if((!query||raw.toLocaleLowerCase().includes(query))&&(!segments.length||hasRecordPath(raw,segments)))c.rows.add(index);
   }
   c.next=index+1;
  }
  return c.rows;
 }
 async findInOversize(start,end,query){
  const streaming=new TextDecoder('utf-8',{ignoreBOM:true});
  let suffix='';
  for(let offset=start;offset<end;){
   const len=Math.min(this.chunkSize,end-offset);
   const value=suffix+streaming.decode(await this.read(this.source,offset,len),{stream:offset+len<end}).toLocaleLowerCase();
   if(value.includes(query))return true;
   suffix=query.length>1?value.slice(-(query.length-1)):'';
   offset+=len;
  }
  return false;
 }
 async page({query='',status='all',path='',page=1,tail=false}={},cancelled){
  query=String(query).toLocaleLowerCase().slice(0,4096);
  const segments=recordPathSegments(path);
  const matched=query||segments.length?await this.ensureMatches(query,status,path,segments,cancelled):null;
  const count=matched?.length??(status==='valid'?this.valid:status==='errors'?this.count-this.valid:this.count);
  const last=Math.max(1,Math.ceil(count/PAGE_SIZE));
  page=tail?last:Math.min(Math.max(1,Math.trunc(page)||1),last);
  const start=(page-1)*PAGE_SIZE, stop=Math.min(start+PAGE_SIZE,count);
  const indexes=[];
  if(matched||status==='all'){
   for(let i=start;i<stop;i++)indexes.push(matched?matched.get(i):i);
  }else{
   for(let index=0,n=0;index<this.count&&n<stop;index++){
    if((status==='valid')!==!!(this.table.get(index,3)&VALID))continue;
    if(n++>=start)indexes.push(index);
   }
  }
  return {count,page,rows:await this.pageRows(indexes,segments)};
 }
 async export({query='',status='all',path=''}={}){
  query=String(query).toLocaleLowerCase().slice(0,4096);
  const segments=recordPathSegments(path);
  const matched=query||segments.length?await this.ensureMatches(query,status,path,segments):null;
  const count=matched?.length??this.count;
  const pieces=[],cursor=await this.cursor();let size=0,batch='';
  for(let n=0;n<count;n++){
   const index=matched?matched.get(n):n;
   if(!matched&&status!=='all'&&(status==='valid')!==!!(this.table.get(index,3)&VALID))continue;
   const start=this.table.get(index,0),end=this.table.get(index,1);
   size+=end-start+1;
   if(size>EXPORT_LIMIT)throw new Error('此次导出超过 128 MiB，请缩小筛选范围');
   const length=end-start;
   if(length>RECORD_LIMIT){
    // Preserve the complete oversized row without decoding it into an unbounded string.
    if(batch){pieces.push(batch);batch='';}
    let offset=start;
    if(this.table.get(index,2)===1&&length>=3&&sameBytes(await this.read(this.source,start,3),[0xef,0xbb,0xbf]))offset+=3;
    const last=await this.read(this.source,end-1,1);
    const limit=last[0]===13?end-1:end;
    while(offset<limit){
     const amount=Math.min(this.chunkSize,limit-offset);
     pieces.push(await this.read(this.source,offset,amount));offset+=amount;
    }
    pieces.push('\n');
   }else{
    batch+=strip(decoder.decode(await cursor(start,end)),this.table.get(index,2))+'\n';
    if(batch.length>=256*1024){pieces.push(batch);batch='';}
   }
  }
  if(batch)pieces.push(batch);
  return new Blob(pieces,{type:'application/x-ndjson'});
 }
 release(){this.table.truncate(0);this.cache=null;this.source=null;}
}
