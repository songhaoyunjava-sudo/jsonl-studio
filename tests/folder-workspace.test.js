import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import native from '../electron/folder.cjs';
import fsSource from '../electron/file-source.cjs';
import {browserDirectory,fileKind,preferredRow} from '../src/folder-workspace.js';

test('browser folder lists supported top-level names only, naturally sorted',()=>{
 const file=(name,webkitRelativePath='logs/'+name)=>({name,webkitRelativePath});
 const result=browserDirectory([file('log10.JSONL'),file('log2.jsonl'),file('doc.json'),file('note.txt'),file('ignored.ndjson','logs/sub/ignored.ndjson')]);
 assert.equal(result.name,'logs');
 assert.deepEqual(result.entries.map(x=>x.name),['doc.json','log2.jsonl','log10.JSONL']);
 assert.equal(fileKind('abc'),null);
 assert.equal(fileKind('a.NDJSON'),'ndjson');
});
test('preferred row restores line, falls back, or tails to newest',()=>{
 const rows=[{line:7},{line:12},{line:19}];
 assert.equal(preferredRow(rows,12),rows[1]);
 assert.equal(preferredRow(rows,5),rows[0]);
 assert.equal(preferredRow(rows,12,true),rows[2]);
 assert.equal(preferredRow([],12),undefined);
});
test('native folder lists without reading, only reads authorized tokens with size limits',async(t)=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jsonl-folder-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.mkdir(path.join(root,'child'));
 await fs.writeFile(path.join(root,'child','nested.json'),'{}');
 await fs.mkdir(path.join(root,'directory.json'));
 await fs.writeFile(path.join(root,'note.txt'),'skip');
 const original=Buffer.from('{"id":9223372036854775807}\n','utf8');
 await fs.writeFile(path.join(root,'task.ndjson'),original);
 await fs.writeFile(path.join(root,'large.json'),'');
 await fs.truncate(path.join(root,'large.json'),fsSource.JSON_MAX+1);
 const folder=await native.listFolder(root);
 assert.deepEqual(folder.entries.map(x=>x.name).sort(),['large.json','task.ndjson']);
 assert.deepEqual(Object.keys(folder.entries[0]).sort(),['id','name']);
 const sources=new fsSource.FileSources();
 const source=await sources.grant(path.join(folder.root,'task.ndjson'),{directory:folder.root});
 assert.deepEqual(await sources.read(source,0,original.length),original);
 await assert.rejects(sources.read({...source,id:'../outside.json'},0,1),/权限/);
 await assert.rejects(sources.grant(path.join(folder.root,'large.json'),{directory:folder.root}),/16 MiB/);
 await fs.unlink(path.join(root,'task.ndjson'));
 await assert.rejects(sources.read(source,0,original.length));
});
test('native folder excludes symlinks and refuses files replaced by a symlink',{skip:process.platform==='win32'},async(t)=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jsonl-folder-link-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.writeFile(path.join(root,'source.json'),'{}');
 await fs.symlink('source.json',path.join(root,'initial.json'));
 const folder=await native.listFolder(root);
 assert.equal(folder.entries.length,1);
 const sources=new fsSource.FileSources();
 const source=await sources.grant(path.join(folder.root,'source.json'),{directory:folder.root});
 await fs.unlink(path.join(root,'source.json'));
 await fs.symlink('initial.json',path.join(root,'source.json'));
 await assert.rejects(sources.read(source,0,2),/链接/);
});
