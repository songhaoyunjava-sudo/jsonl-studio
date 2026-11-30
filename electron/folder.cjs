const fs=require('node:fs/promises');
const {constants}=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const LIMIT=5000;
const accepts=/\.(jsonl|ndjson|json)$/i;
async function listFolder(chosen){
 const root=await fs.realpath(chosen),lookup=new Map();
 let truncated=false;
 for await(const entry of await fs.opendir(root)){
  if(!entry.isFile()||!accepts.test(entry.name))continue;
  if(lookup.size>=LIMIT){truncated=true;break;}
  lookup.set(randomUUID(),entry.name);
 }
 return {root,lookup,label:path.basename(root)||root,entries:[...lookup].map(([id,name])=>({id,name})),truncated};
}
async function readFolderFile(folder,id){
 const name=typeof id==='string'&&folder?.lookup.get(id);
 if(!name)throw new Error('文件不在当前授权的文件夹中');
 const target=path.join(folder.root,name);
 const visible=await fs.lstat(target);
 if(!visible.isFile()||visible.isSymbolicLink())throw new Error('该文件已变更，请重新选择文件夹');
 const resolved=await fs.realpath(target);
 if(path.relative(folder.root,path.dirname(resolved))!=='')throw new Error('文件不在当前授权的文件夹中');
 const limit=/\.json$/i.test(name)?2*1024*1024:100*1024*1024;
 if(visible.size>limit)throw new Error('文件超过 '+limit/1024/1024+' MiB 上限');
 const handle=await fs.open(resolved,constants.O_RDONLY|(process.platform==='win32'?0:constants.O_NOFOLLOW|constants.O_NONBLOCK));
 try{
  const stat=await handle.stat();
  if(!stat.isFile()||stat.ino!==visible.ino||stat.dev!==visible.dev)throw new Error('该文件已变更，请重新选择文件夹');
  if(stat.size>limit)throw new Error('文件超过 '+limit/1024/1024+' MiB 上限');
  const bytes=Buffer.alloc(stat.size+1);
  let offset=0;
  while(offset<bytes.length){
   const {bytesRead}=await handle.read(bytes,offset,bytes.length-offset,offset);
   if(!bytesRead)break;
   offset+=bytesRead;
  }
  if(offset>stat.size)throw new Error('读取时文件发生增长，请重试');
  return {name,lastModified:stat.mtimeMs,bytes:bytes.subarray(0,offset)};
 }finally{await handle.close();}
}
module.exports={listFolder,readFolderFile};
