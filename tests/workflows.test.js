import test from 'node:test';
import assert from 'node:assert/strict';
import {logInfo,snapshotChanged} from '../src/workflows.js';
test('log aliases and structured messages',()=>{assert.deepEqual(logInfo({ts:123,severity:'warn',msg:{ok:false}}),{timestamp:'123',level:'WARN',message:'{\n  "ok": false\n}'});assert.equal(logInfo(42),null);assert.equal(logInfo({other:true}),null);});
test('file snapshot detects append, truncate and same-size rewrite',()=>{const before={size:100,lastModified:1};assert.equal(snapshotChanged(before,{size:100,lastModified:1}),false);for(const after of [{size:101,lastModified:1},{size:1,lastModified:2},{size:100,lastModified:2}])assert.equal(snapshotChanged(before,after),true);assert.equal(snapshotChanged(null,before),true);});
test('missing or blank log levels are not inferred as INFO',()=>{
 assert.equal(logInfo({timestamp:'2026-11-30',message:'timeout'}).level,'');
 assert.equal(logInfo({message:'retry',level:'   '}).level,'');
 assert.equal(logInfo({level:' info '}).level,'INFO');
});
