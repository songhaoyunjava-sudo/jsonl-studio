import {readFile,matches,summarize} from './core.js';
let rows=[], filtered=[];
self.onmessage=async({data})=>{
 const {type,id}=data;
 try{
  if(type==='load'){rows=await readFile(data.file,progress=>postMessage({type:'progress',progress})); filtered=rows;postMessage({type:'loaded',count:rows.length,valid:rows.filter(r=>r.valid).length});}
  if(type==='query'){filtered=rows.filter(r=>matches(r,data.query,data.status));const page=data.tail?Math.max(1,Math.ceil(filtered.length/100)):Math.min(Math.max(1,data.page),Math.max(1,Math.ceil(filtered.length/100)));postMessage({type:'page',id,page,count:filtered.length,rows:filtered.slice((page-1)*100,page*100).map(summarize)});}
  if(type==='detail')postMessage({type:'detail',id,row:rows.find(r=>r.line===data.line)});
  if(type==='export')postMessage({type:'export',blob:new Blob(filtered.map(r=>r.raw+'\n'),{type:'application/x-ndjson'})});
 }catch(e){postMessage({type:'error',message:e.message});}
};
