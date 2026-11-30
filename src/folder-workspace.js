const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
export function fileKind(name){
 const ext=name.split('.').at(-1)?.toLowerCase();
 return /\.(jsonl|ndjson|json)$/i.test(name)?ext:null;
}
export const sortEntries=entries=>[...entries].sort((a,b)=>
 Number(b.kind==='directory')-Number(a.kind==='directory')||collator.compare(a.name,b.name)||a.name.localeCompare(b.name));
export function folderFileKey(trail,name){return JSON.stringify([...trail.map(part=>part.name),name]);}
export function browserDirectory(files){
 const candidates=Array.from(files),limit=5000,nodes=new Map();
 const name=candidates[0]?.webkitRelativePath?.split('/')[0]??'所选文件夹';
 const root={id:'root',name,kind:'directory',entries:new Map(),truncated:false,parent:null};
 nodes.set(root.id,root);
 let sequence=0;
 function add(node,entry){
  const key=entry.kind+':'+entry.name;
  if(node.entries.has(key))return node.entries.get(key);
  if(node.entries.size>=limit){node.truncated=true;return null;}
  entry.id=String(++sequence);
  if(entry.kind==='directory'){entry.parent=node;entry.entries=new Map();nodes.set(entry.id,entry);}
  node.entries.set(key,entry);return entry;
 }
 for(const file of candidates){
  const parts=file.webkitRelativePath?.split('/')??[];
  if(parts.length<2||parts[0]!==name||parts.at(-1)!==file.name||parts.some(part=>!part||part==='.'||part==='..'))continue;
  let node=root;
  for(const part of parts.slice(1,-1)){
   node=add(node,{name:part,kind:'directory'});
   if(!node)break;
  }
  if(node&&fileKind(file.name))add(node,{name:file.name,kind:'file',file});
 }
 function snapshot(node){
  const trail=[];
  for(let parent=node;parent;parent=parent.parent)trail.unshift({id:parent.id,name:parent.name});
  return {name:node.name,trail,entries:sortEntries([...node.entries.values()].map(({id,name,kind,file})=>({id,name,kind,file}))),truncated:!!node.truncated};
 }
 return {root:snapshot(root),navigate(id){const node=nodes.get(id);if(node)return snapshot(node);}};
}
export function preferredRow(rows,line,following=false){
 if(following)return rows.at(-1);
 return rows.find(row=>row.line===line)??rows[0];
}
