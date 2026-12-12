import {MAX_INPUT, analyzeJson, diffJson, findPointer, formatJson, formatPreview, previewNode} from './json-analysis.js';

export const INPUT_PREVIEW=128*1024;
export const OUTPUT_PREVIEW=128*1024;
const DIFF_PREVIEW=4*1024, CLIP_LIMIT=16*1024*1024, MAX_LABEL=160, MAX_POINTER=16*1024;
const capped=(value,max)=>value.length>max?value.slice(0,max)+'…':value;
const structureError=e=>({message:e.message,line:e.line,column:e.column});

export function makeAnalysisSession(){
 let parsed=null,comparison=null,changes=[],changeOffset=0,nodes=[],ids=new WeakMap();
 function comparisonPage(offset){
  const result=diffJson(comparison.left,comparison.right,500,512,offset);
  changes=result.changes;changeOffset=offset;
  return {count:result.count,offset,changes:changes.map((c,id)=>({
   id:offset+id,type:c.type,path:c.path,pathTruncated:c.pathTruncated,left:previewNode(c.left),right:previewNode(c.right)
  }))};
 }
 function inline(node,key,parent=null){
  let id=ids.get(node);
  if(id===undefined){id=nodes.length;nodes.push({node,key,parent});ids.set(node,id);}
  return {id,label:key===undefined?null:capped(key,MAX_LABEL),kind:node.kind,preview:previewNode(node),childrenCount:node.children?.length??0};
 }
 async function read(source){
  if(typeof source==='string'){
   if(source.length>MAX_INPUT)throw new Error('粘贴内容超过 16 Mi UTF-16 代码单元限制');
   return source;
  }
  if(!(source instanceof Blob))throw new Error('未提供 JSON 内容');
  if(source.size>MAX_INPUT)throw new Error('单份 JSON 文件最大 16 MiB');
  let raw;
  try{raw=new TextDecoder('utf-8',{fatal:true}).decode(await source.arrayBuffer());}
  catch{throw new Error('无法读取文件；请选择 UTF-8 JSON');}
  return raw;
 }
 function parse(raw,side){
  try{return analyzeJson(raw);}
  catch(e){e.message=side+e.message;throw e;}
 }
 return async function process(action,data={}){
  if(action==='run'){
   parsed=null;comparison=null;changes=[];changeOffset=0;nodes=[];ids=new WeakMap();
   let leftRaw, rightRaw;
   const leftPreview={}, rightPreview={};
   const compare=data.mode==='compare';
   try{
    try{leftRaw=await read(data.left);}catch(e){if(compare)e.message='左侧：'+e.message;throw e;}
    leftPreview.text=leftRaw.slice(0,INPUT_PREVIEW);leftPreview.truncated=leftRaw.length>INPUT_PREVIEW;
    const left=parse(leftRaw,compare?'左侧：':'');
    if(compare){
     try{rightRaw=await read(data.right);}catch(e){e.message='右侧：'+e.message;throw e;}
     rightPreview.text=rightRaw.slice(0,INPUT_PREVIEW);rightPreview.truncated=rightRaw.length>INPUT_PREVIEW;
     const right=parse(rightRaw,'右侧：');
     comparison={left,right};
     return {leftPreview,rightPreview,result:comparisonPage(0)};
    }
    parsed=left;
    const {count,duplicates,maxDepth}=parsed;
    return {leftPreview,count,duplicates,maxDepth,root:inline(parsed.root)};
   }catch(e){return {leftPreview,rightPreview,analysisError:structureError(e)};}
  }
  if(action==='diffPage'){
   if(!comparison)throw new Error('请先比较两份 JSON');
   if(!Number.isSafeInteger(data.offset)||data.offset<0||data.offset%500!==0)throw new Error('差异页码无效');
   return comparisonPage(data.offset);
  }
  if(action==='diffDetail'){
   const change=changes[data.id-changeOffset];if(!change)throw new Error('差异已失效');
   const render=node=>node?formatPreview(node,{indent:2},DIFF_PREVIEW):{text:'—',truncated:false};
   return {left:render(change.left),right:render(change.right)};
  }
  if(!parsed)throw new Error('请先校验 JSON');
  if(action==='children'){
   const node=nodes[data.id]?.node;if(!node)throw new Error('节点已失效');
   const offset=Number.isSafeInteger(data.offset)&&data.offset>=0?data.offset:0;
   // Slice before serialization: the renderer only receives 40 bounded, shallow descriptors.
   return (node.children??[]).slice(offset,offset+40).map(child=>inline(child.node,child.key,data.id));
  }
  if(action==='formatPreview')return formatPreview(parsed.root,data.options,OUTPUT_PREVIEW);
  if(action==='copyResult')return formatJson(parsed.root,{...data.options,maxOutput:CLIP_LIMIT});
  if(action==='download')return new Blob([formatJson(parsed.root,data.options)],{type:'application/json'});
  if(action==='path'||action==='pick'||action==='copyNode'){
   let path=data.path;
   if(action==='pick'){
    const segments=[];let size=0,id=data.id;
    if(!nodes[id])throw new Error('节点已失效');
    while(nodes[id].parent!==null){
     const {key,parent}=nodes[id];
     const escaped=key.length>MAX_POINTER?'':key.replaceAll('~','~0').replaceAll('/','~1');
     size+=1+escaped.length;
     if(size>MAX_POINTER||key.length>MAX_POINTER)throw new Error('此节点路径过长，不能提取');
     segments.push(escaped);id=parent;
    }
    path=segments.length?'/'+segments.reverse().join('/'):'';
   }
   if(typeof path!=='string'||path.length>MAX_POINTER)throw new Error('JSON Pointer 最多 16,384 个代码单元');
   const node=findPointer(parsed.root,path);
   if(action==='copyNode')return formatJson(node,{...data.options,maxOutput:CLIP_LIMIT});
   return {...formatPreview(node,data.options,OUTPUT_PREVIEW),path,id:ids.get(node)};
  }
  throw new Error('未知的分析操作');
 };
}

if(typeof self!=='undefined'&&typeof self.postMessage==='function'){
 const process=makeAnalysisSession();
 self.onmessage=async ({data})=>{
  try{self.postMessage({id:data.id,result:await process(data.action,data.payload)});}
  catch(e){self.postMessage({id:data.id,error:structureError(e)});}
 };
}
