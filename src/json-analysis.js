// Strict JSON reader retaining source number and string tokens instead of rounding via Number.
export const MAX_INPUT=16*1024*1024;
export const MAX_JSON_NODES=100000;
export const MAX_JSON_DEPTH=128;
export const MAX_OUTPUT=64*1024*1024;
const NUMBER=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const WHITE=/[ \r\t\n]*/y;
export function analyzeJson(input){
 let pos=0,count=0,maxDepth=0,duplicates=0;
 function fail(message,at=pos){
  let line=1,column=1;
  for(let i=0;i<at;i++){
   if(input.charCodeAt(i)===13){line++;column=1;if(i+1<at&&input.charCodeAt(i+1)===10)i++;}
   else if(input.charCodeAt(i)===10){line++;column=1;}
   else column++;
  }
  throw Object.assign(new SyntaxError(message),{line,column,offset:at});
 }
 if(input.length>MAX_INPUT)fail('输入超出 16 Mi UTF-16 代码单元限制');
 if(input.charCodeAt(0)===0xfeff)pos++;
 function space(){WHITE.lastIndex=pos;WHITE.exec(input);pos=WHITE.lastIndex;}
 function read(regex){regex.lastIndex=pos;const match=regex.exec(input);if(match)pos=regex.lastIndex;return match?.[0];}
 function string(){
  // Scan linearly to handle long strings without regex backtracking or JS stack overflows.
  const start=pos++;
  while(pos<input.length){
   const ch=input[pos++];
   if(ch==='"')return input.slice(start,pos);
   if(ch==='\\'){
    const escape=input[pos++];
    if(escape==='u'){for(let j=0;j<4;j++)if(!/[0-9a-f]/i.test(input[pos++]??''))fail('无效的 Unicode 转义',Math.min(pos-1,input.length));}
    else if(!escape||!'"\\/bfnrt'.includes(escape))fail('无效的字符串转义',Math.min(pos-1,input.length));
   }else if(ch.charCodeAt(0)<32)fail('字符串包含未转义控制字符',pos-1);
  }
  fail('字符串未闭合');
 }
 function node(depth){
  space();if(depth>MAX_JSON_DEPTH)fail('嵌套超出 128 层');if(++count>MAX_JSON_NODES)fail('节点超过 100,000 个');
  maxDepth=Math.max(maxDepth,depth);const ch=input[pos];
  if(ch==='{'||ch==='['){
   pos++;const kind=ch==='{'?'object':'array',close=ch==='{'?'}':']',children=[],seen=new Set();
   space();if(input[pos]===close){pos++;return {kind,children};}
   while(true){
    space();let key=String(children.length),keyRaw;
    if(kind==='object'){
     if(input[pos]!=='"')fail('对象键必须使用双引号');
     keyRaw=string();key=JSON.parse(keyRaw);if(seen.has(key))duplicates++;seen.add(key);
     space();if(input[pos]!==':')fail('对象键后缺少冒号');pos++;
    }
    children.push({key,keyRaw,node:node(depth+1)});
    space();if(input[pos]===close){pos++;return {kind,children};}
    if(input[pos]!==',')fail('此处需要逗号或 '+close);pos++;
   }
  }
  if(ch==='"')return {kind:'string',raw:string()};
  if(ch==='-'||(ch>='0'&&ch<='9')){const raw=read(NUMBER);if(raw)return {kind:'number',raw};}
  for(const raw of ['true','false','null'])if(input.startsWith(raw,pos)){pos+=raw.length;return {kind:raw==='null'?'null':'boolean',raw};}
  fail('此处需要有效的 JSON 值');
 }
 const root=node(0);space();if(pos!==input.length)fail('JSON 值后有多余内容');
 return {root,count,maxDepth,duplicates};
}
function printJson(node,{compact=false,sort=false,indent=2}={},write){
 const pad=compact?'':' '.repeat(indent);
 function nodeText(n,depth){
  if(!n.children){write(n.raw);return;}
  const object=n.kind==='object';
  const children=object&&sort?[...n.children].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0):n.children;
  write(object?'{':'[');
  for(let i=0;i<children.length;i++){
   if(i)write(',');
   if(!compact){write('\n');write(pad.repeat(depth+1));}
   const child=children[i];if(object){write(child.keyRaw);write(compact?':':': ');}
   nodeText(child.node,depth+1);
  }
  if(children.length&&!compact){write('\n');write(pad.repeat(depth));}
  write(object?'}':']');
 }
 nodeText(node,0);
}
export function formatJson(node, options={}){
 const parts=[];let length=0;const max=options.maxOutput??MAX_OUTPUT;
 printJson(node,options,part=>{
  length+=part.length;
  if(length>max)throw new Error('生成文本超过大小限制；可尝试压缩或缩小选择范围');
  parts.push(part);
 });
 return parts.join('');
}
export function formatPreview(node,options={},limit=128*1024){
 const parts=[];let remaining=limit;
 const stop={};
 try{
  printJson(node,options,part=>{
   if(part.length>remaining){if(remaining)parts.push(part.slice(0,remaining));throw stop;}
   parts.push(part);remaining-=part.length;
  });
 }catch(e){
  if(e!==stop)throw e;
  return {text:parts.join(''),truncated:true};
 }
 return {text:parts.join(''),truncated:false};
}
export const childPointer=(path,key)=>path+'/'+key.replaceAll('~','~0').replaceAll('/','~1');
export function findPointer(root,path){
 if(path==='')return root;
 if(!path.startsWith('/')||/~(?![01])/.test(path))throw new Error('请输入有效的 JSON Pointer，例如 /data/0/id');
 let node=root;
 for(const part of path.slice(1).split('/')){
  const key=part.replaceAll('~1','/').replaceAll('~0','~');
  const matches=node?.children?.filter(c=>c.key===key)??[];
  if(matches.length>1)throw new Error('此路径命中重复键，无法唯一定位');
  node=matches[0]?.node;
 }
 if(!node)throw new Error('未找到该路径');
 return node;
}
export function diffJson(left,right,limit=500,pathLimit=Infinity,offset=0){
 if(left.duplicates||right.duplicates)throw new Error('含重复键的对象无法无歧义对比');
 let count=0;const changes=[];
 const segments=[];
 function limitedPath(){
  let path='';
  for(const segment of segments){
   let remaining=pathLimit-path.length;
   if(remaining<1)return {path,pathTruncated:true};
   path+='/';remaining--;
   for(let i=0;i<segment.length;i++){
    const token=segment[i]==='~'?'~0':segment[i]==='/'?'~1':segment[i];
    if(token.length>remaining)return {path,pathTruncated:true};
    path+=token;remaining-=token.length;
   }
  }
  return {path,pathTruncated:false};
 }
 function descend(a,b,key){segments.push(key);walk(a,b);segments.pop();}
 function add(type,a,b){
  count++;
  if(count>offset&&changes.length<limit)changes.push({type,...limitedPath(),left:a,right:b});
 }
 function walk(a,b){
  if(!a||!b){add(a?'removed':'added',a,b);return;}
  if(a.kind!==b.kind){add('changed',a,b);return;}
  if(!a.children){
   if(a.raw!==b.raw&&(a.kind!=='string'||JSON.parse(a.raw)!==JSON.parse(b.raw)))add('changed',a,b);
   return;
  }
  if(a.kind==='array'){
   for(let i=0;i<Math.max(a.children.length,b.children.length);i++)descend(a.children[i]?.node,b.children[i]?.node,String(i));
  }else{
   const other=new Map(b.children.map(c=>[c.key,c.node]));
   for(const c of a.children){descend(c.node,other.get(c.key),c.key);other.delete(c.key);}
   for(const [key,node] of other)descend(undefined,node,key);
  }
 }
 walk(left.root,right.root);return {changes,count};
}
export function previewNode(n){
 if(!n)return '—';
 if(n.children)return n.kind==='object'?'{ '+n.children.length+' 个键 }':'[ '+n.children.length+' 项 ]';
 return n.raw.length>240?n.raw.slice(0,240)+'…':n.raw;
}
