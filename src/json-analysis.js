// Strict JSON reader retaining source number and string tokens instead of rounding via Number.
export const MAX_INPUT=2*1024*1024;
const NUMBER=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const WHITE=/[ \r\t\n]*/y;
export function analyzeJson(input){
 let pos=0,count=0,maxDepth=0,duplicates=0;
 function fail(message,at=pos){
  const lines=input.slice(0,at).split(/\r\n|\r|\n/);
  throw Object.assign(new SyntaxError(message),{line:lines.length,column:lines.at(-1).length+1,offset:at});
 }
 if(input.length>MAX_INPUT)fail('输入超出 2 Mi 字符限制');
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
  space();if(depth>128)fail('嵌套超出 128 层');if(++count>100000)fail('节点超过 100,000 个');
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
export function formatJson(node,{compact=false,sort=false,indent=2}={}){
 const parts=[],pad=compact?'':' '.repeat(indent);
 function write(n,depth){
  if(!n.children){parts.push(n.raw);return;}
  const object=n.kind==='object';
  const children=object&&sort?[...n.children].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0):n.children;
  parts.push(object?'{':'[');
  for(let i=0;i<children.length;i++){
   if(i)parts.push(',');
   if(!compact)parts.push('\n',pad.repeat(depth+1));
   const child=children[i];if(object)parts.push(child.keyRaw,compact?':':': ');
   write(child.node,depth+1);
  }
  if(children.length&&!compact)parts.push('\n',pad.repeat(depth));
  parts.push(object?'}':']');
 }
 write(node,0);return parts.join('');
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
export function diffJson(left,right,limit=500){
 if(left.duplicates||right.duplicates)throw new Error('含重复键的对象无法无歧义对比');
 let count=0;const changes=[];
 function add(type,path,a,b){
  count++;
  if(changes.length<limit)changes.push({type,path,left:a,right:b});
 }
 function walk(a,b,path){
  if(!a||!b){add(a?'removed':'added',path,a,b);return;}
  if(a.kind!==b.kind){add('changed',path,a,b);return;}
  if(!a.children){
   if(a.raw!==b.raw&&(a.kind!=='string'||JSON.parse(a.raw)!==JSON.parse(b.raw)))add('changed',path,a,b);
   return;
  }
  if(a.kind==='array'){
   for(let i=0;i<Math.max(a.children.length,b.children.length);i++)walk(a.children[i]?.node,b.children[i]?.node,childPointer(path,String(i)));
  }else{
   const other=new Map(b.children.map(c=>[c.key,c.node]));
   for(const c of a.children){walk(c.node,other.get(c.key),childPointer(path,c.key));other.delete(c.key);}
   for(const [key,node] of other)walk(undefined,node,childPointer(path,key));
  }
 }
 walk(left.root,right.root,'');return {changes,count};
}
export function previewNode(n){
 if(!n)return '—';
 if(n.children)return n.kind==='object'?'{ '+n.children.length+' 个键 }':'[ '+n.children.length+' 项 ]';
 return n.raw.length>240?n.raw.slice(0,240)+'…':n.raw;
}
