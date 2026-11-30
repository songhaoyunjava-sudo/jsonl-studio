const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
export function fileKind(name){
 const ext=name.split('.').at(-1)?.toLowerCase();
 return /\.(jsonl|ndjson|json)$/i.test(name)?ext:null;
}
export const sortEntries=entries=>[...entries].sort((a,b)=>collator.compare(a.name,b.name)||a.name.localeCompare(b.name));
export function browserDirectory(files){
 const candidates=Array.from(files);
 const name=candidates[0]?.webkitRelativePath?.split('/')[0]??'所选文件夹';
 const direct=candidates.filter(file=>{
  const parts=file.webkitRelativePath?.split('/')??[];
  return parts.length===2&&parts[0]===name&&parts[1]===file.name&&fileKind(file.name);
 });
 return {name,entries:sortEntries(direct.map(file=>({id:file.name,name:file.name,file})))};
}
export function preferredRow(rows,line,following=false){
 if(following)return rows.at(-1);
 return rows.find(row=>row.line===line)??rows[0];
}
