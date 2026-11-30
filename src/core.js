import {logInfo,conversationMessages} from './workflows.js';
export const MAX_FILE = 2 * 1024 * 1024 * 1024;
export const MAX_LINE = 2 * 1024 * 1024;
export function parseLine(raw, line) {
  if (line === 1) raw = raw.replace(/^\uFEFF/, '');
  raw = raw.replace(/\r$/, '');
  if (!raw.trim()) return null;
  if (raw.length > MAX_LINE) throw new Error('单行超过 2 MiB 安全限制');
  try { const value = JSON.parse(raw); return {line,raw,valid:true,kind:Array.isArray(value)?'array':value===null?'null':typeof value}; }
  catch(error) { return {line,raw,valid:false,kind:'error',error:error.message}; }
}
export function matches(row, query='', status='all') {
  return (status==='all'||(status==='valid'?row.valid:!row.valid)) && row.raw.toLocaleLowerCase().includes(query.toLocaleLowerCase());
}
export function summarize(row) {
  let log=null,roles='';if(row.valid){const value=JSON.parse(row.raw);log=logInfo(value);roles=conversationMessages(value).map(m=>m.role).join(' → ');}
  return {...row, raw:undefined, preview:row.raw.slice(0,240),log:log?{...log,message:log.message.slice(0,240)}:null,roles:roles.slice(0,200)};
}
export async function readFile(file, onProgress=()=>{}) {
  if(file.size>MAX_FILE) throw new Error('MVP 支持最大 100 MiB 文件');
  const reader=file.stream().pipeThrough(new TextDecoderStream()).getReader();
  const rows=[]; let carry='', line=0, chars=0;
  const add=raw=>{const row=parseLine(raw,++line); if(row) rows.push(row);};
  try {
    while(true){const {done,value}=await reader.read();if(done)break; chars+=value.length; carry+=value; let start=0,index;
      while((index=carry.indexOf('\n',start))!==-1){add(carry.slice(start,index));start=index+1;} carry=carry.slice(start);
      if(carry.length>MAX_LINE)throw new Error('单行超过 2 MiB 安全限制'); onProgress(Math.min(99,Math.round(chars/file.size*100)));
    }
    if(carry) add(carry);
    return rows;
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
}
