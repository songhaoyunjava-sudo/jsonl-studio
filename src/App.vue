<script setup>
import {ref,computed,nextTick,onMounted,onBeforeUnmount} from 'vue';
import {ElMessage} from 'element-plus';
import {FolderOpened,Search,Download,Document,CopyDocument,Close,Check,Warning,Refresh,Files,Lock,Menu,List} from '@element-plus/icons-vue';
import JsonNode from './JsonNode.vue';
import JsonAnalysis from './JsonAnalysis.vue';
import {browserDirectory,fileKind,preferredRow,sortEntries} from './folder-workspace.js';
import {MAX_INPUT} from './json-analysis.js';
import {MAX_FILE} from './core.js';
const workspace=ref('reader'),analysisRecord=ref(null),explorerVisible=ref(false);
const folder=ref(null),folderInput=ref(),activeFolderFile=ref(''),fileLoading=ref(''),folderOpening=ref(false),fileFilter=ref(''),shownFiles=ref(100);
const folderStates=new Map();
let folderOperation=0,directoryOperation=0,restoreLine,requestedLine;
function switchWorkspace(value){workspace.value=value;explorerVisible.value=false;}
function rememberFile(){
 if(activeFolderFile.value&&fileKind(fileName.value)!=='json'&&fileName.value){
  const line=requestedLine??selected.value?.line??restoreLine;
  folderStates.set(activeFolderFile.value,{query:query.value,status:status.value,page:page.value,mode:mode.value,view:view.value,line});
 }
}
function installFolder(result){
 folderOperation++;fileLoading.value='';activeFolderFile.value='';folderStates.clear();folder.value=result;fileFilter.value='';shownFiles.value=100;
}
async function openFolder(){
 if(folderOpening.value)return;
 if(!window.jsonlDesktop?.openDirectory){folderInput.value.click();return;}
 folderOpening.value=true;
 const operation=++directoryOperation;
 try{const result=await window.jsonlDesktop.openDirectory();if(result&&operation===directoryOperation)installFolder({...result,entries:sortEntries(result.entries)});}
 catch(e){if(operation===directoryOperation)ElMessage.error('无法打开文件夹：'+e.message);}
 finally{if(operation===directoryOperation)folderOpening.value=false;}
}
function selectDirectory(event){
 const files=event.target.files;
 if(files.length)installFolder(browserDirectory(files));
 event.target.value='';
}
function openDemoFolder(){
 const fixtures=[
  ['desktop.jsonl',[
   {level:'INFO',message:'退出请求已提交',request_id:'demo-01'},
   {level:'ERROR',message:'等待进程退出超时',request_id:'demo-01'},
   {level:'INFO',message:'收到退出结果',request_id:'demo-01'}
  ].map(row=>JSON.stringify(row)).join('\n')],
  ['runtime.ndjson',[
   {level:'INFO',message:'开始停止进程',request_id:'demo-01'},
   {level:'INFO',message:'重试成功，进程已退出',request_id:'demo-01'}
  ].map(row=>JSON.stringify(row)).join('\n')],
  ['payload.json','{"request_id":9223372036854775807,"result":"ok"}']
 ];
 installFolder({name:'示例文件夹',entries:sortEntries(fixtures.map(([name,raw])=>({id:name,name,file:new File([raw],name)})))});
}
function closeFolder(){
 directoryOperation++;folderOpening.value=false;installFolder(null);window.jsonlDesktop?.closeDirectory?.().catch(()=>{});
}
const native=()=>window.jsonlDesktop;
function releaseNative(source){if(source?.id)native()?.releaseSource(source.id).catch(()=>{});}
function disposeReader(){
 stopWatch();clearTimeout(timer);worker?.terminate();worker=null;releaseNative(activeNative);activeNative=null;
 sequence++;detailSequence++;
}
function clearReader(){
 fileName.value='';fileSize.value=0;loading.value=false;querying.value=false;rows.value=[];selected.value=null;
 total.value=0;valid.value=0;count.value=0;page.value=1;restoreLine=undefined;requestedLine=undefined;
}
function openDocument(file,id='',source=null){
 if(!file&&!source)return false;
 const name=(file??source).name;
 if(fileKind(name)!=='json'){
  if(openFile(file,id,source)){switchWorkspace('reader');return true;}
  return false;
 }
 if(!file||file.size>MAX_INPUT){ElMessage.warning('单个 JSON 文件最大 16 MiB');return false;}
 folderOperation++;fileLoading.value='';
 rememberFile();disposeReader();clearReader();
 activeFolderFile.value=id;analysisRecord.value={file,label:name};switchWorkspace('analysis');return true;
}
async function openFolderEntry(entry){
 if(entry.id===activeFolderFile.value&&!fileLoading.value){
  switchWorkspace(fileKind(entry.name)==='json'?'analysis':'reader');return;
 }
 fileLoading.value=entry.id;
 const operation=++folderOperation;
 let source=null;
 try{
  let file=entry.file;
  if(!file){
   source=await native().grantFolderFile(entry.id);
   if(operation!==folderOperation)return;
   if(fileKind(entry.name)==='json'){
    const chunks=[];
    for(let offset=0;offset<source.size;offset+=4*1024**2){
     const bytes=await native().readRange(source,offset,Math.min(4*1024**2,source.size-offset));
     if(operation!==folderOperation)return;
     chunks.push(bytes);
    }
    file=new File(chunks,source.name,{lastModified:source.lastModified});
   }
  }
  if(operation===folderOperation)openDocument(file,entry.id,file?null:source);
 }catch(e){if(operation===folderOperation)ElMessage.error('无法打开 '+entry.name+'：'+e.message);}
 finally{
  if(source&&activeNative?.id!==source.id)releaseNative(source);
  if(operation===folderOperation)fileLoading.value='';
 }
}
const visibleFolderFiles=computed(()=>{const needle=fileFilter.value.trim().toLocaleLowerCase();return (folder.value?.entries??[]).filter(entry=>entry.name.toLocaleLowerCase().includes(needle));});
const currentFolderEntry=computed(()=>folder.value?.entries.find(entry=>entry.id===activeFolderFile.value));

function analyzeRecord(){if(selected.value){analysisRecord.value={raw:selected.value.raw,label:fileName.value+' · 第 '+selected.value.line+' 行'};switchWorkspace('analysis');}}
import {logInfo,conversationMessages} from './workflows.js';
const fileInput=ref(),searchInput=ref(),fileName=ref(''),fileSize=ref(0),loading=ref(false),progress=ref(0),rows=ref([]),total=ref(0),valid=ref(0),count=ref(0),query=ref(''),status=ref('all'),page=ref(1),selected=ref(null),view=ref('tree'),dragging=ref(false),querying=ref(false);
const partialReady=ref(false),mode=ref('logs'),following=ref(false),watchSource=ref(''),watchStatus=ref(''),refreshing=ref(false);
let worker,activeNative=null,sequence=0,detailSequence=0,timer,watchTimer,watchHandle,previousSnapshot,watchGeneration=0,demoRows=[],demoTick=0;
const messages=computed(()=>conversationMessages(selectedValue.value));
const log=computed(()=>logInfo(selectedValue.value));
function stopWatch(){clearInterval(watchTimer);watchGeneration++;watchFailures=0;watchHandle=null;following.value=false;watchSource.value='';watchStatus.value='';refreshing.value=false;}
function snapshot(file,source=null){
 const current=file??source;
 fileSize.value=current.size;
 previousSnapshot={size:current.size,lastModified:current.lastModified,identity:current.identity,revision:current.revision};
 refreshing.value=true;
 worker.postMessage({type:'update',...(source?{source}:{file})});
}
let probing=false,watchChoice=0,watchFailures=0;
async function pollWatch(){
 if(!following.value||refreshing.value||loading.value||probing||!worker)return;
 const generation=watchGeneration;probing=true;
 try{
  let file,source;
  if(watchSource.value==='demo'){
   demoTick++;
   demoRows.push(JSON.stringify({timestamp:new Date().toISOString(),level:demoTick%5===0?'ERROR':'INFO',message:demoTick%5===0?'模拟请求超时':'模拟请求完成',request_id:'demo_'+demoTick,duration_ms:23+demoTick}));
   file=new File([demoRows.join('\n')+'\n'],'live-demo.jsonl');
  }else if(watchSource.value==='desktop'){
   if(!activeNative)return;
   source=await native().probe(activeNative.id);
  }else file=await watchHandle.getFile();
  if(generation!==watchGeneration||!following.value)return;
  const cur=file??source,prev=previousSnapshot;
  if(!cur){watchStatus.value='等待日志文件重新出现…';return;}
  if(!prev||cur.size!==prev.size||cur.lastModified!==prev.lastModified||cur.revision!==prev.revision||cur.identity!==prev.identity){
   snapshot(file,source);watchStatus.value='正在检查追加或文件变更…';
  }
 }catch(error){
  if(generation!==watchGeneration)return;
  if(error.name==='NotFoundError'){watchStatus.value='等待日志文件重新出现…';return;}
  following.value=false;watchStatus.value='跟随已停止：'+error.message;ElMessage.error(watchStatus.value);
 }finally{probing=false;}
}
async function watchFile(){
 if(!native()&&!window.showOpenFilePicker){ElMessage.warning('此环境不支持文件跟随。请用桌面版或 Chrome / Edge。');return;}
 const request=++watchChoice,operation=folderOperation;
 let source;
 try{
  let file,handle;
  if(native()){source=await native().open();if(!source)return;}
  else{[handle]=await window.showOpenFilePicker({multiple:false});file=await handle.getFile();}
  if(request!==watchChoice||operation!==folderOperation)return;
  if(!openFile(file,'',source))return;
  mode.value='logs';watchHandle=handle;watchSource.value=source?'desktop':'browser';following.value=true;
  const cur=file??source;
  previousSnapshot={size:cur.size,lastModified:cur.lastModified,identity:cur.identity,revision:cur.revision};
  watchStatus.value='每 2 秒检查，追加内容增量索引';
  watchTimer=setInterval(pollWatch,2000);
 }catch(error){if(error.name!=='AbortError')ElMessage.warning('无法跟随文件：'+error.message+'。可改用手动打开文件。');}
 finally{if(source?.id&&activeNative?.id!==source.id)releaseNative(source);}
}
function toggleFollow(){
 following.value=!following.value;
 if(following.value){watchStatus.value='正在跟随最新记录';pollWatch();if(!refreshing.value)requestPage();}
 else watchStatus.value='已暂停，恢复时从上次索引位置继续';
}
function liveDemo(){
 demoTick=0;demoRows=[JSON.stringify({timestamp:new Date().toISOString(),level:'INFO',message:'模拟日志已启动；此数据不是实际文件'})];
 const file=new File([demoRows[0]+'\n'],'live-demo.jsonl');openFile(file);mode.value='logs';
 watchSource.value='demo';following.value=true;previousSnapshot={size:file.size,lastModified:file.lastModified};
 watchStatus.value='模拟数据 · 每 2 秒追加一条';watchTimer=setInterval(pollWatch,2000);
}
function aiSample(){stopWatch();mode.value='ai';view.value='smart';openFile(new File([[
 JSON.stringify({messages:[{role:'system',content:'你是一个旅行助手。'},{role:'user',content:'查一下杭州明天的天气。'},{role:'assistant',content:null,tool_calls:[{id:'call_weather_1',type:'function',function:{name:'weather',arguments:'{"city":"杭州"}'}}]},{role:'tool',tool_call_id:'call_weather_1',content:'{"forecast":"晴","temperature":22}'},{role:'assistant',content:[{type:'text',text:'明天杭州晴，22°C。适合散步。'}]}]}),
 JSON.stringify({message:{role:'assistant',content:[{type:'tool_use',id:'tool_2',name:'search',input:{query:'JSONL'}},{type:'image',source:{type:'url',url:'https://example.invalid/image.png'}}]}}),
 JSON.stringify({role:'user',content:[{type:'tool_result',tool_use_id:'tool_2',content:'找到 3 条记录'}]}),JSON.stringify({custom_event:'未识别的结构仍保留全部原始数据',payload:{ok:true}}),'invalid JSON example'
 ].join('\n')],'ai-conversations.jsonl'));}
function setMode(value){mode.value=value;view.value=value==='json'?'tree':'smart';}
const largeRecord=computed(()=>(selected.value?.raw?.length??0)>256*1024);
const selectedValue=computed(()=>{if(largeRecord.value)return null;try{return JSON.parse(selected.value?.raw)}catch{return null}});
const pretty=computed(()=>selected.value?.valid&&!largeRecord.value?JSON.stringify(selectedValue.value,null,2):selected.value?.raw||'');
const sizeLabel=computed(()=>fileSize.value>=1024**3?(fileSize.value/1024**3).toFixed(2)+' GiB':fileSize.value>=1024**2?(fileSize.value/1024**2).toFixed(1)+' MiB':(fileSize.value/1024).toFixed(1)+' KiB');
const errorCount=computed(()=>total.value-valid.value);
function resetWorker(){
 const instance=new Worker(new URL('./reader.worker.js',import.meta.url),{type:'module'});
 worker=instance;
 instance.onmessage=async({data})=>{
  if(instance!==worker)return;
  if(data.type==='read-range'){
   try{
    if(data.source.id!==activeNative?.id)throw new Error('文件读取已取消');
    const result=await native().readRange(data.source,data.offset,data.length);
    if(instance!==worker)return;
    const bytes=result instanceof ArrayBuffer?result:result.buffer.slice(result.byteOffset,result.byteOffset+result.byteLength);
    instance.postMessage({type:'range-result',requestId:data.requestId,bytes},[bytes]);
   }catch(e){if(instance===worker)instance.postMessage({type:'range-result',requestId:data.requestId,error:e.message});}
   return;
  }
  if(data.type==='progress')progress.value=data.progress;
  if(data.type==='partial'&&loading.value&&!query.value&&status.value==='all'&&page.value===1&&restoreLine==null){
   partialReady.value=data.rows.length>0;rows.value=data.rows;count.value=data.count;total.value=data.count;valid.value=data.valid;
   if(data.rows[0]&&!selected.value)selectRow(data.rows[0]);
  }
  if(data.type==='loaded'){
   total.value=data.count;valid.value=data.valid;loading.value=false;refreshing.value=false;partialReady.value=false;
   if(watchSource.value&&following.value){
    watchFailures=0;
    if(data.mode==='append')watchStatus.value='已增量索引 '+data.addedBytes.toLocaleString()+' 字节';
    if(data.mode==='rebuild')watchStatus.value='检测到截短、替换或改写，已重建索引';
    if(data.mode==='unchanged')watchStatus.value='文件内容未变化';
   }
   requestPage();
  }
  if(data.type==='page'&&data.id===sequence){
   rows.value=data.rows;count.value=data.count;page.value=data.page;querying.value=false;
   const row=preferredRow(rows.value,restoreLine??selected.value?.line,following.value);
   restoreLine=undefined;if(row)selectRow(row);else{selected.value=null;requestedLine=undefined;}
  }
  if(data.type==='detail'&&data.id===detailSequence){
   selected.value=data.row;requestedLine=data.row?.line;
   nextTick(()=>document.querySelector('.record-row.selected')?.scrollIntoView({block:'nearest',inline:'nearest'}));
  }
  if(data.type==='error'){
   const duringRead=['load','update'].includes(data.operation)||(data.operation==null&&(loading.value||refreshing.value));
   if(duringRead){loading.value=false;querying.value=false;refreshing.value=false;partialReady.value=false;}
   if(!duringRead&&data.operation==='query'&&data.id===sequence)querying.value=false;
   if(data.operation==='update'&&following.value&&watchSource.value&&watchFailures<3&&/已变化|变更|改写|截短|NotReadable|ENOENT/i.test(data.message)){
    watchFailures++;previousSnapshot=null;watchStatus.value='文件读取期间发生变化，稍后重试…';return;
   }
   if(duringRead&&watchSource.value){following.value=false;watchStatus.value='跟随已停止：'+data.message;}
   ElMessage.error(data.message);
  }
  if(data.type==='export'){const url=URL.createObjectURL(data.blob);const a=document.createElement('a');a.href=url;a.download=fileName.value.replace(/\.[^.]+$/,'')+'.filtered.jsonl';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 };
 instance.onerror=()=>{if(instance===worker){loading.value=false;querying.value=false;refreshing.value=false;ElMessage.error('读取失败，请重新打开文件');}};
}
function openFile(file,id='',source=null){
 folderOperation++;fileLoading.value='';
 const input=file??source;if(!input)return false;
 if(input.size>MAX_FILE){ElMessage.warning('JSONL 最大支持 2 GiB');return false;}
 rememberFile();const saved=id?folderStates.get(id):null;
 disposeReader();activeNative=source;resetWorker();
 activeFolderFile.value=id;fileName.value=input.name;fileSize.value=input.size;loading.value=true;partialReady.value=false;progress.value=0;rows.value=[];
 selected.value=null;total.value=0;valid.value=0;count.value=0;querying.value=false;
 page.value=saved?.page??1;query.value=saved?.query??'';status.value=saved?.status??'all';
 if(saved){mode.value=saved.mode;view.value=saved.view;}
 restoreLine=saved?.line;requestedLine=undefined;
 worker.postMessage({type:'load',...(source?{source}:{file})});return true;
}
function cancelLoad(){
 folderOperation++;fileLoading.value='';disposeReader();clearReader();partialReady.value=false;activeFolderFile.value='';
 ElMessage.info('已取消读取');
}
function requestPage(){if(!worker||loading.value||refreshing.value)return;detailSequence++;querying.value=true;worker.postMessage({type:'query',id:++sequence,query:query.value,status:status.value,page:page.value,tail:following.value});}
function search(){if(loading.value||refreshing.value)return;clearTimeout(timer);page.value=1;querying.value=true;sequence++;timer=setTimeout(requestPage,180);}
function setStatus(value){if(loading.value||refreshing.value)return;status.value=value;page.value=1;requestPage();}
function selectRow(row){requestedLine=row.line;worker?.postMessage({type:'detail',id:++detailSequence,line:row.line});}
function dropped(event){dragging.value=false;openDocument(event.dataTransfer.files[0]);}
async function copy(){try{await navigator.clipboard.writeText(view.value==='raw'?selected.value.raw:pretty.value);ElMessage.success('已复制当前记录');}catch{ElMessage.warning('复制权限不可用，请在原始视图中手动选择文本');}}
function exportRows(){if(!querying.value&&!loading.value&&!refreshing.value)worker?.postMessage({type:'export'});}
function sample(){const items=Array.from({length:128},(_,i)=>JSON.stringify({id:`evt_${String(i+1).padStart(4,'0')}`,event:['page_view','button_click','purchase','session_start'][i%4],timestamp:`2026-11-11T09:${String(Math.floor(i/3)).padStart(2,'0')}:24Z`,user:{id:`usr_${1024+i%19}`,name:['林晓','Alex Chen','Maya Li','陈墨'][i%4],plan:i%3?'pro':'free'},properties:{page:['/dashboard','/workspace','/checkout'][i%3],duration_ms:120+i*37,device:'desktop',tags:['analytics','production']},success:i%7!==0}));items.splice(17,0,'{"id":"evt_invalid", "event": "purchase", }');items.splice(63,0,'{"id":"evt_invalid_2", "status": undefined}');openFile(new File([items.join('\n')],'product-events.jsonl',{type:'application/x-ndjson'}));}
function keys(e){if(e.key==='Escape'&&explorerVisible.value){explorerVisible.value=false;return;}if((e.ctrlKey||e.metaKey)&&e.key==='o'){e.preventDefault();fileInput.value.click();return;}if(workspace.value!=='reader')return;if((e.ctrlKey||e.metaKey)&&e.key==='f'){e.preventDefault();searchInput.value?.focus();}if(['INPUT','TEXTAREA'].includes(document.activeElement.tagName))return;if(['ArrowDown','ArrowUp'].includes(e.key)&&rows.value.length){e.preventDefault();const index=rows.value.findIndex(r=>r.line===selected.value?.line);const next=index+(e.key==='ArrowDown'?1:-1);if(next>=0&&next<rows.value.length)selectRow(rows.value[next]);}}
onMounted(()=>{window.addEventListener('keydown',keys);view.value='smart';sample();});onBeforeUnmount(()=>{disposeReader();window.removeEventListener('keydown',keys);clearTimeout(timer);});
</script>
<template>
<div class="app-shell" @dragover.prevent="dragging=Array.from($event.dataTransfer.types).includes('Files')" @dragleave.self="dragging=false" @drop.prevent="dropped($event)">
<input ref="fileInput" type="file" accept=".jsonl,.ndjson,.json,.txt,.log" hidden @change="openDocument($event.target.files[0]);$event.target.value=''">
<input ref="folderInput" type="file" webkitdirectory multiple hidden @change="selectDirectory">
<button v-if="explorerVisible" class="explorer-backdrop" aria-label="关闭文件面板" @click="explorerVisible=false"></button>
<aside id="workspace-sidebar" class="sidebar" :class="{'is-visible':explorerVisible}">
 <button class="brand" @click="switchWorkspace('reader')" aria-label="JSONL Studio 文件阅读器"><span class="brand-icon" aria-hidden="true">{ }</span><span>JSONL<span class="brand-light"> Studio</span></span></button>
 <div class="workspace-label">工作空间</div>
 <button class="workspace-nav" :class="{'nav-active':workspace==='reader'}" :aria-current="workspace==='reader'?'page':undefined" @click="switchWorkspace('reader')"><el-icon><Files/></el-icon>文件阅读器<span v-if="workspace==='reader'" class="nav-dot"></span></button>
 <button class="workspace-nav" :class="{'nav-active':workspace==='analysis'}" :aria-current="workspace==='analysis'?'page':undefined" @click="switchWorkspace('analysis')"><el-icon><List/></el-icon>JSON 分析<span v-if="workspace==='analysis'" class="nav-dot"></span></button>
 <section class="explorer" aria-label="文件列表">
  <div class="explorer-header"><span>文件夹</span><button v-if="folder" class="explorer-toggle" aria-label="关闭文件夹" title="关闭文件夹" @click="closeFolder"><el-icon><Close/></el-icon></button></div>
  <button class="explorer-open" :disabled="folderOpening" @click="openFolder"><el-icon><FolderOpened/></el-icon>{{folder?'更换文件夹':'打开文件夹'}}</button>
  <template v-if="folder">
   <div class="explorer-folder" :title="folder.name"><b>{{folder.name}}</b><span>{{folder.entries.length}}{{folder.truncated?'+':''}}</span></div>
   <p v-if="folder.truncated" class="explorer-empty">仅列出前 5,000 个匹配文件。</p>
   <el-input v-if="folder.entries.length>8" class="explorer-filter" v-model="fileFilter" clearable placeholder="筛选文件名" aria-label="筛选文件名" @input="shownFiles=100"/>
   <ul v-if="visibleFolderFiles.length" class="explorer-list">
    <li v-for="entry in visibleFolderFiles.slice(0,shownFiles)" :key="entry.id">
     <button class="explorer-row" :aria-current="entry.id===activeFolderFile?'true':undefined" :aria-busy="fileLoading===entry.id" @click="openFolderEntry(entry)">
      <el-icon><Document/></el-icon><span class="explorer-name" :title="entry.name">{{entry.name}}</span><span class="explorer-badge">{{fileLoading===entry.id?'读取…':fileKind(entry.name)}}</span>
     </button>
    </li>
    <li v-if="shownFiles<visibleFolderFiles.length"><button class="explorer-more" @click="shownFiles+=100">显示更多文件</button></li>
   </ul>
   <p v-else class="explorer-empty">{{folder.entries.length?'没有匹配的文件。':'当前层没有 JSON、JSONL 或 NDJSON 文件。'}}</p>
  </template>
  <div v-else class="explorer-empty">选择本地文件夹，点选文件即可阅读。<button class="explorer-more" @click="openDemoFolder">试用示例文件夹</button></div>
 </section>
 <div class="sidebar-bottom"><span><el-icon><Lock/></el-icon> 仅本机处理</span><span>v0.5</span></div>
</aside>
<main class="main">
 <header class="topbar">
  <button class="explorer-toggle mobile-explorer" aria-label="显示文件面板" aria-controls="workspace-sidebar" :aria-expanded="explorerVisible" @click="explorerVisible=!explorerVisible"><el-icon><Menu/></el-icon></button>
  <div class="breadcrumb">工作空间 <span>/</span> <b>{{workspace==='reader'?'文件阅读器':'JSON 分析'}}</b><template v-if="workspace==='analysis'&&currentFolderEntry"><span>/</span><b class="header-file">{{currentFolderEntry.name}}</b></template></div>
  <div class="desktop-actions"><el-button :icon="Document" @click="fileInput.click()">打开文件</el-button></div>
 </header>
 <JsonAnalysis v-show="workspace==='analysis'" :record="analysisRecord"/>
 <section v-show="workspace==='reader'" class="content">
 <div class="page-heading reader-heading">
  <div class="file-info"><h1>{{fileName||'文件阅读器'}}</h1><span>{{fileName?sizeLabel+' · JSON Lines':'打开或拖入本地 JSONL 文件'}}</span></div>
  <div class="page-tools"><el-button :icon="Refresh" @click="sample" :disabled="loading">加载示例</el-button></div>
 </div>
<div v-if="loading" class="loading-card"><h3>{{partialReady?'可阅读首屏，仍在建立全文件索引…':'正在构建文件索引…'}}</h3><el-progress :percentage="progress"/><el-button @click="cancelLoad">取消读取</el-button></div>
<template v-if="!loading||partialReady"><div class="workflow-bar"><div class="mode-tabs"><button v-for="item in [{value:'logs',label:'实时日志'},{value:'ai',label:'AI 对话'},{value:'json',label:'通用 JSON'}]" :class="{active:mode===item.value}" @click="setMode(item.value)">{{item.label}}</button></div><div class="workflow-actions" v-if="mode==='logs'"><el-button @click="watchFile">选择跟随文件</el-button><el-button @click="liveDemo">运行日志演示</el-button></div><el-button v-if="mode==='ai'" @click="aiSample">加载 AI 对话示例</el-button></div><div v-if="watchSource" class="watch-banner"><i :class="{paused:!following}"></i><strong>{{watchSource==='demo'?'模拟日志':following?'正在跟随':'已暂停'}} · {{total}} 条</strong><span>{{watchStatus}}</span><el-button size="small" @click="toggleFollow">{{following?'暂停':'继续跟随'}}</el-button><el-button size="small" @click="stopWatch">停止</el-button></div><p class="workflow-hint" v-else>{{mode==='logs'?'普通打开为静态快照；日志跟随每 2 秒检查，追加时增量索引。':mode==='ai'?'识别 role/content、messages、message 封装和工具调用；无法识别的内容始终保留原始 JSON。':'共享搜索、分页与树形阅读。文件上限 2 GiB，不上传内容。'}}</p><div class="stats"><button @click="setStatus('all')" :class="{chosen:status==='all'}"><span class="stat-icon blue"><el-icon><Files/></el-icon></span><span><small>全部记录</small><strong>{{total.toLocaleString()}}</strong></span><span class="stat-note">records</span></button><button @click="setStatus('valid')" :class="{chosen:status==='valid'}"><span class="stat-icon green"><el-icon><Check/></el-icon></span><span><small>有效 JSON</small><strong>{{valid.toLocaleString()}}</strong></span><span class="stat-note">{{total?((valid/total)*100).toFixed(1):0}}%</span></button><button @click="setStatus('errors')" :class="{chosen:status==='errors'}"><span class="stat-icon orange"><el-icon><Warning/></el-icon></span><span><small>解析异常</small><strong>{{errorCount.toLocaleString()}}</strong></span><span class="stat-note">{{errorCount?'点击查看':'一切正常'}}</span></button></div>
<div class="reader"><div class="toolbar"><el-input ref="searchInput" v-model="query" :prefix-icon="Search" placeholder="搜索任意字段或内容…" :maxlength="4096" clearable :disabled="loading||refreshing" @input="search" aria-label="搜索记录"/><div class="filters"><button v-for="item in [{value:'all',label:'全部'},{value:'valid',label:'有效'},{value:'errors',label:'异常'}]" :class="{active:status===item.value}" @click="setStatus(item.value)">{{item.label}}</button></div><el-button :icon="Download"  :disabled="!count||querying||loading||refreshing" @click="exportRows">导出结果</el-button></div>
<div class="reader-panels"><section class="records"><div class="panel-heading"><strong>记录列表 <span>{{count.toLocaleString()}}</span></strong><small>{{querying?'检索中…':'↑ ↓ 切换记录'}}</small></div><div class="table-head"><span>行号</span><span>内容预览</span><span>状态</span></div><div class="record-list" tabindex="0" aria-label="记录列表"><button v-for="row in rows" :key="row.line" class="record-row" :class="{selected:selected?.line===row.line,invalid:!row.valid}" @click="selectRow(row)"><span class="line-number">{{String(row.line).padStart(3,'0')}}</span><div><strong>{{!row.valid?'解析异常':mode==='logs'&&row.log?row.log.level:mode==='ai'&&row.roles?row.roles:row.kind}}</strong><p>{{mode==='logs'&&row.log?(row.log.timestamp+' '+row.log.message):row.preview}}</p></div><span class="status-dot" :class="{error:!row.valid}"></span></button><div v-if="!rows.length" class="empty"><el-icon><Search/></el-icon><h3>{{query||status!=='all'?'没有匹配的记录':'还没有记录'}}</h3><p>{{query||status!=='all'?'试试其他关键词或筛选条件':'拖入 JSONL 文件开始阅读'}}</p></div></div><div class="pagination"><span>每页 100 条</span><el-pagination v-if="count>100&&!loading" size="small" :disabled="refreshing" layout="prev, pager, next" :total="count" :page-size="100" v-model:current-page="page" :pager-count="5" @current-change="requestPage"/></div></section>
<section class="detail"><div class="panel-heading"><strong>记录详情 <span v-if="selected">LINE {{selected.line}}</span></strong><div class="detail-actions"><el-button text :disabled="!selected" @click="analyzeRecord">分析此行</el-button><el-button text :icon="CopyDocument" :disabled="!selected" @click="copy">复制</el-button></div></div><div class="detail-tabs"><button v-for="tab in [{value:'smart',label:'场景视图'},{value:'tree',label:'树形视图'},{value:'pretty',label:'格式化'},{value:'raw',label:'原始内容'}]" :class="{active:view===tab.value}" @click="view=tab.value">{{tab.label}}</button><span v-if="selected?.valid" class="json-label">JSON</span></div><div class="detail-content"><template v-if="selected"><div v-if="!selected.valid" class="error-notice"><strong>此行不是有效的 JSON</strong><p>{{selected.error}}</p></div><div v-if="largeRecord"><p class="fallback-note">此记录仅预览前 128 Ki 字符。点「分析此行」查看完整结构，或点「复制」复制原始内容。</p><pre>{{selected.raw.slice(0,128*1024)}}</pre></div><div v-else-if="view==='smart'&&selected.valid&&mode==='ai'&&messages.length" class="conversation"><article v-for="(message,index) in messages" :key="index" class="message-card" :class="message.role"><header><strong>{{message.role}}</strong><span>{{message.name||message.toolCallId||('#'+(index+1))}}</span></header><section v-for="(part,partIndex) in message.parts" :key="partIndex"><small>{{part.label}}</small><pre>{{part.text}}</pre></section></article><p class="fallback-note">所有字段可在「原始内容」中查看。内容仅作文本呈现，不执行工具调用。</p></div><div v-else-if="view==='smart'&&selected.valid&&mode==='logs'&&log" class="log-card"><div class="log-meta"><el-tag :type="['ERROR','FATAL'].includes(log.level)?'danger':log.level==='WARN'?'warning':'info'">{{log.level}}</el-tag><time>{{log.timestamp||'未提供时间戳'}}</time></div><pre>{{log.message||'此记录没有 message / msg / event 字段'}}</pre><details><summary>完整记录</summary><pre>{{pretty}}</pre></details></div><div v-else-if="view==='smart'&&selected.valid"><p class="fallback-note">此记录没有可识别的{{mode==='ai'?'对话':'日志'}}结构，显示完整 JSON。</p><pre>{{pretty}}</pre></div><JsonNode v-else-if="view==='tree'&&selected.valid" :key="selected.line" :value="selectedValue" label=""/><pre v-else>{{view==='raw'?selected.raw:pretty}}</pre></template><div v-else class="empty"><el-icon><Document/></el-icon><h3>选择一条记录</h3><p>在这里查看完整的数据结构</p></div></div><div class="detail-footer"><span><i :class="{error:selected&&!selected.valid}"></i>{{selected?(selected.valid?'有效 JSON':'无效 JSON'):'等待选择'}}</span><span>{{selected?selected.raw.length.toLocaleString()+' 字符':'—'}}</span></div></section></div></div></template>
<footer class="page-footer"><span><el-icon><Lock/></el-icon> 安全的本地解析 · 文件不会上传</span><span>JSONL Studio</span></footer></section></main>
<div v-if="dragging" class="drop-overlay" @dragleave.prevent="dragging=false"><div><el-icon><FolderOpened/></el-icon><h2>放下文件，开始探索</h2><p>JSONL / NDJSON · 最大 2 GiB</p></div></div>
</div>
</template>
