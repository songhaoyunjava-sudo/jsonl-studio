import {analyzeJson,formatPreview} from './json-analysis.js';

export function recordPathSegments(path){
 if(path==='')return [];
 if(typeof path!=='string'||path.length>4096||!path.startsWith('/')||/~(?![01])/.test(path))
  throw new Error('请输入有效的 JSON Pointer，例如 /payload/items/0/id');
 return path.slice(1).split('/').map(segment=>segment.replaceAll('~1','/').replaceAll('~0','~'));
}
export function hasRecordPath(raw,segments){
 let value=JSON.parse(raw);
 for(const key of segments){
  if(value===null||typeof value!=='object'||!Object.hasOwn(value,key))return false;
  if(Array.isArray(value)&&!/^(0|[1-9]\d*)$/.test(key))return false;
  value=value[key];
 }
 return true;
}
export function previewRecordPath(raw,segments,limit=240){
 try{
  let node=analyzeJson(raw).root;
  for(const key of segments)node=node?.children?.findLast(child=>child.key===key)?.node;
  if(!node)return '无法预览此字段';
  const {text,truncated}=formatPreview(node,{compact:true},limit);
  return truncated?text+'…':text;
 }catch{return '字段存在，内容过大，请查看记录详情';}
}
