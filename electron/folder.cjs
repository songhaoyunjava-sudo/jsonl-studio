const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const LIMIT=5000;
const {fileKind}=require('./file-types.mjs');
const identity=s=>[s.dev,s.ino,s.birthtimeMs].join(':');
async function checkDirectory(dir,expected){
 const info=await fs.lstat(dir);
 if(!info.isDirectory()||info.isSymbolicLink()||await fs.realpath(dir)!==dir||
    (expected&&identity(info)!==expected))throw new Error('文件夹已移动、替换或指向链接，请重新选择');
 return identity(info);
}
class FolderWorkspace{
 #trail=[];#entries=new Map();#truncated=false;#sequence=0;
 static async open(chosen){
  const workspace=new FolderWorkspace(),dir=await fs.realpath(chosen);
  const first={id:randomUUID(),name:path.basename(dir)||dir,dir,identity:await checkDirectory(dir)};
  await workspace.#scan([first],++workspace.#sequence);
  return workspace;
 }
 get current(){return this.#trail.at(-1);}
 snapshot(){
  return {name:this.current.name,trail:this.#trail.map(({id,name})=>({id,name})),
   entries:[...this.#entries.values()].map(({id,name,kind})=>({id,name,kind})),truncated:this.#truncated};
 }
 async #scan(trail,seq){
  for(const part of trail)await checkDirectory(part.dir,part.identity);
  const dir=trail.at(-1).dir,entries=new Map();
  let truncated=false;
  for await(const entry of await fs.opendir(dir)){
   const kind=entry.isDirectory()?'directory':entry.isFile()&&fileKind(entry.name)?'file':null;
   if(!kind)continue;
   if(entries.size>=LIMIT){truncated=true;break;}
   const id=randomUUID();entries.set(id,{id,name:entry.name,kind});
  }
  for(const part of trail)await checkDirectory(part.dir,part.identity);
  if(seq!==this.#sequence)return null;
  this.#trail=trail;this.#entries=entries;this.#truncated=truncated;
  return this.snapshot();
 }
 async navigate(id){
  const seq=++this.#sequence;
  if(typeof id!=='string')throw new Error('文件夹不在当前授权的列表中');
  const ancestor=this.#trail.findIndex(part=>part.id===id);
  if(ancestor!==-1)return this.#scan(this.#trail.slice(0,ancestor+1),seq);
  const entry=this.#entries.get(id);
  if(entry?.kind!=='directory')throw new Error('文件夹不在当前授权的列表中');
  const dir=path.join(this.current.dir,entry.name);
  const trail=[...this.#trail,{id,name:entry.name,dir}];
  trail.at(-1).identity=await checkDirectory(dir);
  return this.#scan(trail,seq);
 }
 async grantFile(id,sources){
  const entry=typeof id==='string'?this.#entries.get(id):null;
  if(entry?.kind!=='file')throw new Error('文件不在当前授权的列表中');
  const trail=this.#trail;
  for(const part of trail)await checkDirectory(part.dir,part.identity);
  if(trail!==this.#trail)throw new Error('文件夹已切换，请重试');
  const directory=trail.at(-1).dir;
  return sources.grant(path.join(directory,entry.name),{directory,follow:fileKind(entry.name)!=='json'});
 }
}
module.exports={FolderWorkspace};
