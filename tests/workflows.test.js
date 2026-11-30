import test from 'node:test';
import assert from 'node:assert/strict';
import {logInfo,conversationMessages,snapshotChanged} from '../src/workflows.js';
test('log aliases and structured messages',()=>{assert.deepEqual(logInfo({ts:123,severity:'warn',msg:{ok:false}}),{timestamp:'123',level:'WARN',message:'{\n  "ok": false\n}'});assert.equal(logInfo(42),null);assert.equal(logInfo({other:true}),null);});
test('single role, envelope and message arrays',()=>{for(const v of [{role:'user',content:'你好'},{message:{role:'user',content:'你好'}},{messages:[{role:'user',content:'你好'}]}])assert.equal(conversationMessages(v)[0].parts[0].text,'你好');});
test('tool calls preserve arguments and tool result linkage',()=>{const input={messages:[{role:'assistant',tool_calls:[{id:'1',function:{name:'weather',arguments:'{"city":"杭州"}'}}]},{role:'tool',tool_call_id:'1',content:'晴'}]};const rows=conversationMessages(input);assert.match(rows[0].parts[0].label,/weather/);assert.match(rows[0].parts[0].text,/杭州/);assert.equal(rows[1].toolCallId,'1');});
test('mixed content blocks never lose unknown payloads',()=>{const input={role:'assistant',content:[{type:'text',text:'<script>alert(1)</script>'},{type:'image',url:'https://example.invalid/image'},{type:'tool_use',name:'search',input:{q:'hi'}},{type:'tool_result',content:'ok'},null]};const parts=conversationMessages(input)[0].parts;assert.equal(parts.length,5);assert.equal(parts[0].text,'<script>alert(1)</script>');assert.match(parts[1].text,/example.invalid/);assert.match(parts[2].text,/search/);});
test('unknown records and mixed message arrays fallback',()=>{assert.deepEqual(conversationMessages({custom:1}),[]);assert.deepEqual(conversationMessages(null),[]);assert.deepEqual(conversationMessages([1,2]),[]);const rows=conversationMessages({messages:[{role:'user',content:'ok'},{custom:'keep'},null]});assert.equal(rows.length,3);assert.match(rows[1].parts[0].text,/keep/);});
test('file snapshot detects append, truncate and same-size rewrite',()=>{const before={size:100,lastModified:1};assert.equal(snapshotChanged(before,{size:100,lastModified:1}),false);for(const after of [{size:101,lastModified:1},{size:1,lastModified:2},{size:100,lastModified:2}])assert.equal(snapshotChanged(before,after),true);assert.equal(snapshotChanged(null,before),true);});
test('missing or blank log levels are not inferred as INFO',()=>{
 assert.equal(logInfo({timestamp:'2026-11-30',message:'timeout'}).level,'');
 assert.equal(logInfo({message:'retry',level:'   '}).level,'');
 assert.equal(logInfo({level:' info '}).level,'INFO');
});
