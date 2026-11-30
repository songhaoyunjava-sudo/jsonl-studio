const fs=require('node:fs/promises');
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
module.exports={listFolder};
