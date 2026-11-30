import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import native from '../electron/file-source.cjs';

async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jsonl-source-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'watch.jsonl');await fs.writeFile(file,'{"msg":"引"}\n');
 return {dir,file,sources:new native.FileSources()};
}
test('authorized ranges preserve UTF-8 bytes, are limited and revoke cleanly',async t=>{
 const {file,sources}=await fixture(t);
 const a=await sources.grant(file);
 assert.equal((await sources.read(a,8,3)).toString('utf8'),'引');
 await assert.rejects(sources.read(a,0,native.RANGE_MAX+1),/范围/);
 await assert.rejects(sources.read(a,-1,1),/范围/);
 await assert.rejects(sources.read(a,0,a.size+1),/范围/);
 assert.throws(()=>sources.describe(a.id),/未开启/);
 sources.release(a.id);
 await assert.rejects(sources.read(a,0,1),/已失效/);
});
test('large native grants stay metadata-only and can read a far offset',async t=>{
 const {file,sources}=await fixture(t);
 const far=256*1024**2;
 const h=await fs.open(file,'r+');
 try{await h.write(Buffer.from('Z'),0,1,far);}finally{await h.close();}
 const source=await sources.grant(file);
 assert.equal(source.size,far+1);assert.equal(source.bytes,undefined);
 assert.equal((await sources.read(source,far,1)).toString(),'Z');
});
test('native watch distinguishes append, shrink and path replacement',async t=>{
 const {file,sources}=await fixture(t);
 const base=await sources.grant(file,{follow:true});
 await fs.appendFile(file,'{"n":2}\n');
 const append=await sources.describe(base.id);
 assert.equal(append.identity,base.identity);
 assert.equal((await sources.read(append,base.size,append.size-base.size)).toString(),'{"n":2}\n');
 await fs.truncate(file,0);
 const shrink=await sources.describe(base.id);
 assert.equal(shrink.size,0);
 await assert.rejects(sources.read(append,0,1),/变更/);
 await fs.rename(file,file+'.old');
 assert.equal(await sources.describe(base.id),null);
 await fs.writeFile(file,'{}\n');
 const rotated=await sources.describe(base.id);
 assert.notEqual(rotated.identity,base.identity);
 assert.equal((await sources.read(rotated,0,rotated.size)).toString(),'{}\n');
});
