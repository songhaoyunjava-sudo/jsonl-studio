import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeJson as parse,formatJson,findPointer,diffJson,MAX_INPUT} from '../src/json-analysis.js';
test('format and compact preserve arbitrarily large integers, decimal and exponent text',()=>{
 const raw='{"id":9223372036854775807,"value":0.1234567890123456789,"big":1e999}';
 assert.equal(formatJson(parse(raw).root,{compact:true}),raw);
 assert.equal(formatJson(parse(raw).root,{sort:true,compact:true}),'{"big":1e999,"id":9223372036854775807,"value":0.1234567890123456789}');
});
test('strict syntax and line/column are reported',()=>{
 for(const bad of ['[1,]','{"x":01}','{"x":1,}','{"x":NaN}','true false','"\\x"','"\\u0Q42"','"a\nb"','\u00a0[]'])assert.throws(()=>parse(bad),SyntaxError);
 assert.throws(()=>parse('{\r\n  "a": 1,\r\n  }'),{line:3,column:3});
});
test('primitives, UTF-8 BOM, CRLF, empty containers and strings are accepted',()=>{
 for(const raw of ['null','false','true','"你好"','[]','{}','-0','-1.2E+9'])assert.equal(formatJson(parse('\uFEFF\r\n'+raw).root,{compact:true}),raw);
 assert.doesNotThrow(()=>parse('"'+ 'a'.repeat(1500000)+'"'));
});
test('JSON Pointer supports escaped, empty and hostile-looking keys without treating them as properties',()=>{
 const {root}=parse('{"a/b":{"~key":[0,{"":42}]},"__proto__":{"ok":true}}');
 assert.equal(findPointer(root,'/a~1b/~0key/1/').raw,'42');
 assert.equal(findPointer(root,'/__proto__/ok').raw,'true');
 assert.equal(findPointer(root,''),root);
 for(const path of ['a','/~9','/missing','/a~1b/~0key/01'])assert.throws(()=>findPointer(root,path));
});
test('duplicate keys survive formatting but cannot yield ambiguous comparison or extraction',()=>{
 const raw='{"x":1,"\\u0078":2}'; const doc=parse(raw);
 assert.equal(doc.duplicates,1);assert.equal(formatJson(doc.root,{compact:true}),raw);
 assert.throws(()=>diffJson(doc,doc),/重复键/);assert.throws(()=>findPointer(doc.root,'/x'),/重复键/);
});
test('diff compares object keys, decoded strings and array indices while conserving numeric literals',()=>{
 const a=parse('{"a/b":[1,2],"value":9223372036854775807,"remove":true,"key":"\\u0041"}');
 const b=parse('{"key":"A","value":9223372036854775808,"a/b":[1,3,4],"new":null}');
 assert.deepEqual(diffJson(a,b).changes.map(c=>[c.type,c.path]),[['changed','/a~1b/1'],['added','/a~1b/2'],['changed','/value'],['removed','/remove'],['added','/new']]);
 assert.equal(diffJson(a,b,1).count,5);
 assert.equal(diffJson(parse('{"a":2,"b":3}'),parse('{"b":3,"a":2}')).count,0);
});
test('size, depth and node count fail gracefully',()=>{
 assert.throws(()=>parse(' '.repeat(MAX_INPUT+1)),/限制/);
 assert.throws(()=>parse('['.repeat(129)+'0'+']'.repeat(129)),/128/);
 assert.throws(()=>parse('['+'0,'.repeat(100000)+'0]'),/100,000/);
});
