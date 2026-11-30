const fs=require('node:fs/promises');
const {constants}=require('node:fs');
const {randomUUID}=require('node:crypto');
const path=require('node:path');

const RANGE_MAX=4*1024**2;
const JSON_MAX=16*1024**2;
const JSONL_MAX=2*1024**3;
const safeOpenFlags=constants.O_RDONLY|(process.platform==='win32'?0:constants.O_NOFOLLOW|constants.O_NONBLOCK);
const identity=s=>[s.dev,s.ino,s.birthtimeMs].join(':');
const revision=s=>[s.mtimeMs,s.ctimeMs].join(':');
const limitFor=n=>/\.json$/i.test(n)?JSON_MAX:JSONL_MAX;
const limitLabel=n=>n===JSON_MAX?'16 MiB':'2 GiB';

class FileSources{
 #leases=new Map();
 async grant(file,{directory=null,follow=false}={}){
  const name=path.basename(file);
  if(!directory)file=await fs.realpath(file);
  const id=randomUUID(),lease={id,file,name,directory,follow,limit:limitFor(name)};
  const result=await this.#inspect(lease);
  if(this.#leases.size>=8)throw new Error('正在读取的文件过多，请关闭其他文件后重试');
  this.#leases.set(id,lease);
  return result;
 }
 release(id){this.#leases.delete(id);}
 #lookup(id){
  const lease=typeof id==='string'?this.#leases.get(id):undefined;
  if(!lease)throw new Error('文件读取权限已失效，请重新选择文件');
  return lease;
 }
 async #checkPath({file,directory}){
  const info=await fs.lstat(file);
  if(!info.isFile()||info.isSymbolicLink())throw new Error('所选文件不是普通文件或已被替换为链接');
  const real=await fs.realpath(file);
  if(directory&&path.relative(directory,path.dirname(real))!=='')throw new Error('文件不在当前授权的文件夹中');
  if(real!==file)throw new Error('文件路径已变化，请重新选择');
  return info;
 }
 async #inspect(lease){
  const stat=await this.#checkPath(lease);
  if(stat.size>lease.limit)throw new Error('文件超过 '+limitLabel(lease.limit)+' 上限');
  return {id:lease.id,name:lease.name,size:stat.size,identity:identity(stat),lastModified:stat.mtimeMs,revision:revision(stat)};
 }
 describe(id){
  const lease=this.#lookup(id);
  if(!lease.follow)throw new Error('该文件未开启跟随');
  return this.#inspect(lease).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
 }
 async read(source,offset,length){
  const lease=this.#lookup(source?.id);
  if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(length)||offset<0||length<1||length>RANGE_MAX||
     !Number.isSafeInteger(source?.size)||source.size<0||source.size>lease.limit||
     offset+length>source.size)throw new Error('读取范围无效');
  const visible=await this.#checkPath(lease);
  const file=await fs.open(lease.file,safeOpenFlags);
  const check=stat=>{
   if(!stat.isFile()||identity(stat)!==identity(visible)||identity(stat)!==source.identity||stat.size<source.size||
     (stat.size===source.size&&revision(stat)!==source.revision))throw new Error('文件在读取期间变更，请重新读取');
  };
  try{
   check(await file.stat());
   const bytes=Buffer.alloc(length);let done=0;
   while(done<length){
    const {bytesRead}=await file.read(bytes,done,length-done,offset+done);
    if(!bytesRead)throw new Error('文件在读取期间截短，请重新读取');
    done+=bytesRead;
   }
   check(await file.stat());
   return bytes;
  }finally{await file.close();}
 }
}
module.exports={FileSources,RANGE_MAX,JSON_MAX,JSONL_MAX};
