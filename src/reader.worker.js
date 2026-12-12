import {ByteLineIndex,blobSource} from './byte-index.js';

let index=new ByteLineIndex(),filter={query:'',status:'all',path:''},rangeId=0,opening=false;
let running=false,latestQuery=0,latestDetail=0;
const pendingRanges=new Map(),queue=[];
function readSource({file,source}){
 if(file)return blobSource(file);
 if(!source)return null;
 return {
  ...source,
  read(offset,length){
   const requestId=++rangeId;
   return new Promise((resolve,reject)=>{
    pendingRanges.set(requestId,{resolve,reject});
    postMessage({type:'read-range',requestId,source,offset,length});
   });
  }
 };
}
async function detail(data) {
 const row=await index.detail(data.line);
 if(data.id===latestDetail)postMessage({type:'detail',id:data.id,row});
}
function reportError(error,data){
 if(error?.name==='AbortError')return;
 postMessage({type:'error',operation:data.type,id:data.id,message:error?.message??String(error)});
}
async function dispatch(data){
 const {type,id}=data;
 if(type==='load'){
  opening=true;filter={query:'',status:'all',path:''};
  try{
   const result=await index.open(readSource(data),{
    progress:progress=>postMessage({type:'progress',progress}),
    partial:async(progress)=>{
     const {rows}=await index.page();
     postMessage({type:'partial',count:index.count,valid:index.valid,progress,rows});
    }
   });
   postMessage({type:'loaded',...result});
  }finally{opening=false;}
 }else if(type==='update'){
  const result=await index.update(readSource(data),{forceRebuild:data.forceRebuild,progress:progress=>postMessage({type:'progress',progress})});
  postMessage({type:'loaded',...result});
 }else if(type==='jump'){
  if(id!==latestQuery)return;
  const path=data.path??'';
  const result=await index.pageForLine(data.line,path,()=>id!==latestQuery);
  if(id!==latestQuery)return;
  if(!result||result.filtered){postMessage({type:'jump-missing',id,filtered:!!result?.filtered});return;}
  filter={query:'',status:'all',path};
  postMessage({type:'page',id,jumpLine:data.line,...result});
 }else if(type==='query'){
  if(id!==latestQuery)return;
  const {query='',status='all',path=''}=data;
  const result=await index.page(data,()=>id!==latestQuery,data.reportProgress?(percent=>postMessage({type:'query-progress',id,percent})):undefined);
  if(id===latestQuery){filter={query,status,path};postMessage({type:'page',id,...result});}
 }else if(type==='detail'){
  if(id===latestDetail)await detail(data);
 }else if(type==='export'){
  postMessage({type:'export',blob:await index.export(data.filters??filter)});
 }
}
async function drain(){
 if(running)return;
 running=true;
 try{
  while(queue.length){
   const data=queue.shift();
   try{await dispatch(data);}catch(error){reportError(error,data);}
  }
 }finally{running=false;}
}
self.onmessage=({data})=>{
 if(data.type==='range-result'){
  const item=pendingRanges.get(data.requestId);
  if(!item)return;
  pendingRanges.delete(data.requestId);
  if(data.error)item.reject(new Error(data.error));else item.resolve(data.bytes);
  return;
 }
 if(data.type==='cancel-query'){latestQuery=data.id;return;}
 if(data.type==='query'||data.type==='jump')latestQuery=data.id;
 if(data.type==='detail'){
  latestDetail=data.id;
  // The UI can read a previewed row while the remaining offsets are still scanned.
  if(opening&&index.indexOfLine(data.line)>=0){
   detail(data).catch(error=>reportError(error,data));
   return;
  }
 }
 queue.push(data);void drain();
};
