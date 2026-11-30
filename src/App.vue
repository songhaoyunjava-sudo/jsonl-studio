<script setup>
import {ref,computed,nextTick,onMounted,onBeforeUnmount} from 'vue';
import {ElMessage} from 'element-plus';
import {FolderOpened,Search,Download,Document,CopyDocument,Close,Files,Lock,Menu,ArrowLeft,ArrowRight,ArrowUp,ArrowDown} from '@element-plus/icons-vue';
import JsonNode from './JsonNode.vue';
import JsonAnalysis from './JsonAnalysis.vue';
import WorkspaceGlyph from './WorkspaceGlyph.vue';
import WorkspaceEmpty from './WorkspaceEmpty.vue';
import {browserDirectory,fileKind,folderFileKey,preferredRow,sortEntries} from './folder-workspace.js';
import {recordPathSegments} from './record-path.js';
import {MAX_INPUT} from './json-analysis.js';
import {MAX_FILE} from './core.js';
const workspace=ref('reader'),analysisRecord=ref(null),explorerVisible=ref(false);
const brandLogo=import.meta.env.BASE_URL+'brand/jsonl-studio.svg';
const openShortcut=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ O':'Ctrl O';
const folder=ref(null),folderInput=ref(),activeFolderFile=ref(''),fileLoading=ref(''),folderOpening=ref(false),fileFilter=ref(''),shownFiles=ref(100);
const folderHeading=ref(),explorerList=ref(),navigating=ref('');
const folderStates=new Map();
let browserFolder=null;
let folderOperation=0,directoryOperation=0,restoreLine;
const requestedLine=ref();
function switchWorkspace(value){workspace.value=value;explorerVisible.value=false;}
function rememberFile(){
 if(activeFolderFile.value&&fileKind(fileName.value)!=='json'&&fileName.value){
  const line=requestedLine.value??selected.value?.line??restoreLine;
  folderStates.set(activeFolderFile.value,{query:query.value,status:status.value,page:page.value,path:activePath.value,mode:mode.value,view:view.value,line});
 }
}
function installFolder(result){
 folderOperation++;fileLoading.value='';activeFolderFile.value='';folderStates.clear();setLocation(result);
}
function setLocation(result){
 folder.value=result?{...result,entries:sortEntries(result.entries)}:null;
 fileFilter.value='';shownFiles.value=100;
 if(explorerList.value)explorerList.value.scrollTop=0;
}
async function navigateFolder(id){
 if(folderOpening.value||navigating.value)return;
 const operation=++directoryOperation;
 navigating.value=id;
 folderOperation++;fileLoading.value='';
 try{
  const result=browserFolder?browserFolder.navigate(id):await native().navigateDirectory(id);
  if(result&&operation===directoryOperation){
   setLocation(result);
   await nextTick();
   if(operation===directoryOperation)folderHeading.value?.focus({preventScroll:true});
  }
 }catch(e){if(operation===directoryOperation)ElMessage.error('无法进入文件夹：'+e.message);}
 finally{if(operation===directoryOperation)navigating.value='';}
}
async function openFolder(){
 if(folderOpening.value||navigating.value)return;
 if(!window.jsonlDesktop?.openDirectory){folderInput.value.click();return;}
 folderOpening.value=true;
 const operation=++directoryOperation;
 try{const result=await window.jsonlDesktop.openDirectory();if(result&&operation===directoryOperation){browserFolder=null;installFolder(result);}}
 catch(e){if(operation===directoryOperation)ElMessage.error('无法打开文件夹：'+e.message);}
 finally{if(operation===directoryOperation)folderOpening.value=false;}
}
function selectDirectory(event){
 const files=event.target.files;
 if(files.length){browserFolder=browserDirectory(files);installFolder(browserFolder.root);}
 event.target.value='';
}
function closeFolder(){
 directoryOperation++;folderOpening.value=false;navigating.value='';browserFolder=null;installFolder(null);window.jsonlDesktop?.closeDirectory?.().catch(()=>{});
}
const native=()=>window.jsonlDesktop;
function releaseNative(source){if(source?.id)native()?.releaseSource(source.id).catch(()=>{});}
function disposeReader(){
 stopWatch();clearTimeout(timer);worker?.terminate();worker=null;releaseNative(activeNative);activeNative=null;
 sequence++;detailSequence++;
}
function clearReader(){
 pathInput.value='';activePath.value='';fileName.value='';fileSize.value=0;loading.value=false;querying.value=false;rows.value=[];selected.value=null;
 total.value=0;valid.value=0;count.value=0;page.value=1;restoreLine=undefined;requestedLine.value=undefined;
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
function entryKey(entry){return folderFileKey(folder.value.trail,entry.name);}
async function openFolderEntry(entry){
 if(folderOpening.value||navigating.value)return;
 if(entry.kind==='directory'){await navigateFolder(entry.id);return;}
 const key=entryKey(entry);
 if(key===activeFolderFile.value&&!fileLoading.value){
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
  if(operation===folderOperation)openDocument(file,key,file?null:source);
 }catch(e){if(operation===folderOperation)ElMessage.error('无法打开 '+entry.name+'：'+e.message);}
 finally{
  if(source&&activeNative?.id!==source.id)releaseNative(source);
  if(operation===folderOperation)fileLoading.value='';
 }
}
const visibleFolderFiles=computed(()=>{const needle=fileFilter.value.trim().toLocaleLowerCase();return (folder.value?.entries??[]).filter(entry=>entry.name.toLocaleLowerCase().includes(needle));});
const currentFolderEntry=computed(()=>folder.value?.entries.find(entry=>entry.kind==='file'&&entryKey(entry)===activeFolderFile.value));

function analyzeRecord(){if(selected.value){analysisRecord.value={raw:selected.value.raw,label:fileName.value+' · 第 '+selected.value.line+' 行'};switchWorkspace('analysis');}}
const fileInput=ref(),searchInput=ref(),fileName=ref(''),fileSize=ref(0),loading=ref(false),progress=ref(0),rows=ref([]),total=ref(0),valid=ref(0),count=ref(0),query=ref(''),status=ref('all'),page=ref(1),selected=ref(null),view=ref('tree'),dragging=ref(false),querying=ref(false);
const partialReady=ref(false),mode=ref('logs'),following=ref(false),watchSource=ref(''),watchStatus=ref(''),refreshing=ref(false);
let worker,activeNative=null,sequence=0,detailSequence=0,timer,watchTimer,watchHandle,previousSnapshot,watchGeneration=0;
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
  if(watchSource.value==='desktop'){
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
function setMode(value){mode.value=value;}
const largeRecord=computed(()=>(selected.value?.raw?.length??0)>256*1024);
const selectedValue=computed(()=>{if(largeRecord.value)return null;try{return JSON.parse(selected.value?.raw)}catch{return null}});
const pretty=computed(()=>selected.value?.valid&&!largeRecord.value?JSON.stringify(selectedValue.value,null,2):selected.value?.raw||'');
const sizeLabel=computed(()=>fileSize.value>=1024**3?(fileSize.value/1024**3).toFixed(2)+' GiB':fileSize.value>=1024**2?(fileSize.value/1024**2).toFixed(1)+' MiB':(fileSize.value/1024).toFixed(1)+' KiB');
const errorCount=computed(()=>total.value-valid.value);
const jumpLine=ref(''),pathInput=ref(''),activePath=ref('');
let navigationEdge=null;
const currentRow=computed(()=>rows.value.findIndex(row=>row.line===(requestedLine.value??selected.value?.line)));
const canPrevious=computed(()=>!querying.value&&rows.value.length>0&&(currentRow.value>0||page.value>1));
const canNext=computed(()=>!querying.value&&rows.value.length>0&&(currentRow.value<rows.value.length-1||page.value*100<count.value));
function stepRecord(direction){
 if(!(direction<0?canPrevious.value:canNext.value))return false;
 if(following.value){following.value=false;watchStatus.value='已暂停跟随，正在查看记录';}
 const offset=currentRow.value+direction;
 if(rows.value[offset])selectRow(rows.value[offset]);
 else{
  page.value+=direction;
  requestPage(direction<0?'last':'first');
 }
 return true;
}
function applyRecordPath(value=pathInput.value){
 if(!fileName.value||loading.value||refreshing.value)return;
 const path=String(value);
 try{recordPathSegments(path);}catch(e){ElMessage.warning(e.message);return;}
 pathInput.value=path;
 if(path===activePath.value)return;
 clearTimeout(timer);activePath.value=path;page.value=1;requestPage();
}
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
  if(data.type==='partial'&&loading.value&&!query.value&&!activePath.value&&status.value==='all'&&page.value===1&&restoreLine==null){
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
  if(data.type==='jump-missing'&&data.id===sequence){
   querying.value=false;ElMessage.warning('该行为空白行，或行号已超出文件范围');return;
  }
  if(data.type==='page'&&data.id===sequence){
   if(data.jumpLine!=null){
    query.value='';status.value='all';pathInput.value='';activePath.value='';navigationEdge=null;restoreLine=data.jumpLine;jumpLine.value='';
    if(following.value){following.value=false;watchStatus.value='已暂停跟随，正在查看指定行';}
   }
   rows.value=data.rows;count.value=data.count;page.value=data.page;querying.value=false;
   const row=navigationEdge==='last'?rows.value.at(-1):navigationEdge==='first'?rows.value[0]:preferredRow(rows.value,restoreLine??selected.value?.line,following.value);
   navigationEdge=null;
   restoreLine=undefined;if(row)selectRow(row);else{selected.value=null;requestedLine.value=undefined;}
  }
  if(data.type==='detail'&&data.id===detailSequence){
   selected.value=data.row;requestedLine.value=data.row?.line;
   nextTick(()=>document.querySelector('.record-row.selected')?.scrollIntoView({block:'nearest',inline:'nearest'}));
  }
  if(data.type==='error'){
   const duringRead=['load','update'].includes(data.operation)||(data.operation==null&&(loading.value||refreshing.value));
   if(duringRead){loading.value=false;querying.value=false;refreshing.value=false;partialReady.value=false;}
   if(!duringRead&&['query','jump'].includes(data.operation)&&data.id===sequence){querying.value=false;navigationEdge=null;}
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
 selected.value=null;total.value=0;valid.value=0;count.value=0;querying.value=false;jumpLine.value='';
 page.value=saved?.page??1;query.value=saved?.query??'';status.value=saved?.status??'all';
 pathInput.value=activePath.value=saved?.path??'';navigationEdge=null;
 if(saved){mode.value=saved.mode;view.value=saved.view;}
 restoreLine=saved?.line;requestedLine.value=undefined;
 worker.postMessage({type:'load',...(source?{source}:{file})});return true;
}
function cancelLoad(){
 folderOperation++;fileLoading.value='';disposeReader();clearReader();partialReady.value=false;activeFolderFile.value='';
 ElMessage.info('已取消读取');
}
function requestPage(edge=null){if(!worker||loading.value||refreshing.value)return;navigationEdge=typeof edge==='string'?edge:null;detailSequence++;querying.value=true;worker.postMessage({type:'query',id:++sequence,query:query.value,status:status.value,path:activePath.value,page:page.value,tail:following.value});}
function goToLine(){
 if(!worker||!fileName.value||loading.value||refreshing.value||querying.value)return;
 const input=String(jumpLine.value).trim();
 const line=Number(input);
 if(!/^\d+$/.test(input)||!Number.isSafeInteger(line)||line<1){ElMessage.warning('请输入从 1 开始的文件行号');return;}
 clearTimeout(timer);detailSequence++;querying.value=true;
 worker.postMessage({type:'jump',id:++sequence,line});
}
function search(){if(loading.value||refreshing.value)return;clearTimeout(timer);page.value=1;querying.value=true;sequence++;timer=setTimeout(requestPage,180);}
function setStatus(value){if(loading.value||refreshing.value)return;status.value=value;page.value=1;requestPage();}
function selectRow(row){requestedLine.value=row.line;worker?.postMessage({type:'detail',id:++detailSequence,line:row.line});}
function dropped(event){dragging.value=false;openDocument(event.dataTransfer.files[0]);}
async function copy(){try{await navigator.clipboard.writeText(view.value==='raw'?selected.value.raw:pretty.value);ElMessage.success('已复制当前记录');}catch{ElMessage.warning('复制权限不可用，请在原始视图中手动选择文本');}}
function exportRows(){if(!querying.value&&!loading.value&&!refreshing.value)worker?.postMessage({type:'export'});}
function keys(e){if(e.key==='Escape'&&explorerVisible.value){explorerVisible.value=false;return;}if((e.ctrlKey||e.metaKey)&&e.key==='o'){e.preventDefault();fileInput.value.click();return;}if(workspace.value!=='reader')return;if((e.ctrlKey||e.metaKey)&&e.key==='f'){e.preventDefault();searchInput.value?.focus();}if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.target?.closest?.('input,textarea,select,[contenteditable],.sidebar'))return;if(['ArrowDown','ArrowUp'].includes(e.key)&&stepRecord(e.key==='ArrowDown'?1:-1))e.preventDefault();}
onMounted(()=>{window.addEventListener('keydown',keys);});onBeforeUnmount(()=>{disposeReader();window.removeEventListener('keydown',keys);clearTimeout(timer);});
</script>
<template>
<div class="app-shell" @dragover.prevent="dragging=Array.from($event.dataTransfer.types).includes('Files')" @dragleave.self="dragging=false" @drop.prevent="dropped($event)">
<input ref="fileInput" type="file" accept=".jsonl,.ndjson,.json,.txt,.log" hidden @change="openDocument($event.target.files[0]);$event.target.value=''">
<input ref="folderInput" type="file" webkitdirectory multiple hidden @change="selectDirectory">
<button v-if="explorerVisible" class="explorer-backdrop" aria-label="关闭文件面板" @click="explorerVisible=false"></button>
<aside id="workspace-sidebar" class="sidebar" :class="{'is-visible':explorerVisible}">
 <button class="brand" @click="switchWorkspace('reader')" aria-label="JSONL Studio 文件阅读器">
  <img class="brand-logo" :src="brandLogo" alt="" width="42" height="42">
  <span>JSONL Studio<small>LOCAL WORKBENCH</small></span>
 </button>
 <nav class="workspace-menu" aria-label="工作空间">
  <button class="workspace-nav" :class="{'nav-active':workspace==='reader'}" :aria-current="workspace==='reader'?'page':undefined" @click="switchWorkspace('reader')"><WorkspaceGlyph name="records"/>文件阅读器</button>
  <button class="workspace-nav" :class="{'nav-active':workspace==='analysis'}" :aria-current="workspace==='analysis'?'page':undefined" @click="switchWorkspace('analysis')"><WorkspaceGlyph name="braces"/>JSON 分析</button>
 </nav>
 <section class="explorer" aria-label="文件列表">
  <div class="explorer-header"><span>本地文件夹</span><button v-if="folder" class="explorer-toggle" aria-label="关闭文件夹" title="关闭文件夹" @click="closeFolder"><el-icon><Close/></el-icon></button></div>
  <button class="explorer-open" :disabled="folderOpening||!!navigating" @click="openFolder"><WorkspaceGlyph name="folder"/>{{folder?'更换文件夹':'打开文件夹'}}</button>
  <template v-if="folder">
   <div class="explorer-folder" :title="folder.trail.map(part=>part.name).join(' / ')">
    <button v-if="folder.trail.length>1" class="explorer-toggle explorer-parent" type="button" :disabled="!!navigating||folderOpening" aria-label="返回上一级" title="返回上一级" @click="navigateFolder(folder.trail.at(-2).id)"><el-icon><ArrowLeft/></el-icon></button>
    <b ref="folderHeading" tabindex="-1">{{folder.name}}</b><span>{{folder.entries.length}}{{folder.truncated?'+':''}}</span>
   </div>
   <p v-if="folder.truncated" class="explorer-empty">仅列出当前层前 5,000 个符合条件的项目。</p>
   <el-input v-if="folder.entries.length>8" class="explorer-filter" v-model="fileFilter" clearable placeholder="筛选当前层名称" aria-label="筛选当前层名称" @input="shownFiles=100"/>
   <ul v-if="visibleFolderFiles.length" ref="explorerList" class="explorer-list" :aria-busy="!!navigating">
    <li v-for="entry in visibleFolderFiles.slice(0,shownFiles)" :key="entry.id">
     <button class="explorer-row" :class="{'explorer-directory':entry.kind==='directory'}" :aria-current="entry.kind==='file'&&entryKey(entry)===activeFolderFile?'true':undefined" :disabled="!!navigating||folderOpening" :aria-busy="fileLoading===entry.id||navigating===entry.id" @click="openFolderEntry(entry)">
      <el-icon><FolderOpened v-if="entry.kind==='directory'"/><Document v-else/></el-icon>
      <span class="explorer-name" :title="entry.name">{{entry.name}}</span>
      <el-icon v-if="entry.kind==='directory'" aria-hidden="true"><ArrowRight/></el-icon>
      <span v-else class="explorer-badge">{{fileLoading===entry.id?'读取…':fileKind(entry.name)}}</span>
     </button>
    </li>
    <li v-if="shownFiles<visibleFolderFiles.length"><button class="explorer-more" @click="shownFiles+=100">显示更多</button></li>
   </ul>
   <p v-else class="explorer-empty">{{folder.entries.length?'当前层没有匹配的项目。':'当前层没有子文件夹或支持的文件（JSON、JSONL、NDJSON）。'}}</p>
  </template>
  <p v-else class="explorer-caption">打开文件夹后，在这里切换文件。</p>
 </section>
 <div class="sidebar-bottom"><span><el-icon><Lock/></el-icon> 仅本机处理</span><span class="sidebar-version">V0.5</span></div>
</aside>
<main class="main">
 <header class="topbar">
  <button class="explorer-toggle mobile-explorer" aria-label="显示文件面板" aria-controls="workspace-sidebar" :aria-expanded="explorerVisible" @click="explorerVisible=!explorerVisible"><el-icon><Menu/></el-icon></button>
  <div class="breadcrumb"><span class="workbench-dot" aria-hidden="true"></span><b>本地工作区</b><template v-if="workspace==='analysis'&&currentFolderEntry"><span>/</span><b class="header-file">{{currentFolderEntry.name}}</b></template></div>
  <div class="desktop-actions"><el-button type="primary" class="open-document" @click="fileInput.click()"><WorkspaceGlyph name="folder"/>打开文件 <kbd>{{openShortcut}}</kbd></el-button></div>
 </header>
 <JsonAnalysis v-show="workspace==='analysis'" :record="analysisRecord"/>
 <section v-show="workspace==='reader'" class="content reader-workspace">
 <div class="page-heading reader-heading">
  <div class="file-info"><h1>{{fileName||'文件阅读器'}}</h1><span>{{fileName?sizeLabel+' · JSON Lines':'阅读 JSONL 日志和 AI 对话'}}</span></div><span class="format-label">JSONL <i></i> NDJSON</span>
 </div>
<div v-if="loading" class="loading-card"><h3>{{partialReady?'可阅读首屏，仍在建立全文件索引…':'正在构建文件索引…'}}</h3><el-progress :percentage="progress"/><el-button @click="cancelLoad">取消读取</el-button></div>
<div class="workflow-bar"><div class="mode-tabs" role="group" aria-label="阅读方式"><button v-for="item in [{value:'logs',label:'实时日志'},{value:'ai',label:'AI 对话'},{value:'json',label:'通用 JSON'}]" :class="{active:mode===item.value}" :aria-pressed="mode===item.value" @click="setMode(item.value)">{{item.label}}</button></div><div class="workflow-actions" v-if="mode==='logs'"><el-button text @click="watchFile"><span class="follow-icon" aria-hidden="true"></span>跟随文件</el-button></div></div><div v-if="watchSource" class="watch-banner"><i :class="{paused:!following}"></i><strong>{{following?'正在跟随':'已暂停'}} · {{total}} 条</strong><span>{{watchStatus}}</span><el-button size="small" @click="toggleFollow">{{following?'暂停':'继续跟随'}}</el-button><el-button size="small" @click="stopWatch">停止</el-button></div>
<div class="reader"><div class="toolbar" :class="{'toolbar-idle':!fileName}"><span v-if="!fileName" class="toolbar-caption"><WorkspaceGlyph name="records"/>记录工作区</span><el-input ref="searchInput" v-model="query" :prefix-icon="Search" placeholder="搜索任意字段或内容…" :maxlength="4096" clearable :disabled="!fileName||loading||refreshing" @input="search" aria-label="搜索记录"/><div class="filters"><button v-for="item in [{value:'all',label:'全部'},{value:'valid',label:'有效'},{value:'errors',label:'异常'}]" :class="{active:status===item.value}" :aria-pressed="status===item.value" :disabled="!fileName||loading||refreshing" @click="setStatus(item.value)">{{item.label}}<span v-if="fileName&&!activePath&&!query" class="filter-count">{{(item.value==='all'?total:item.value==='valid'?valid:errorCount).toLocaleString()}}</span></button></div><form class="line-jump" v-if="fileName" @submit.prevent="goToLine">
 <el-input v-model="jumpLine" aria-label="目标行号" placeholder="行号" inputmode="numeric" :maxlength="10" :disabled="loading||refreshing||querying"/>
 <el-button native-type="submit" title="按原始行号定位；成功时清除筛选并暂停跟随" :disabled="!jumpLine||loading||refreshing||querying">跳转</el-button>
</form><el-button :icon="Download"  :disabled="!count||querying||loading||refreshing" @click="exportRows">导出结果</el-button></div>
<div class="reader-panels"><section class="records"><div class="panel-heading"><strong>记录 <span v-if="fileName">{{count.toLocaleString()}}</span></strong><div v-if="fileName" class="record-navigation" role="group" aria-label="切换记录">
 <small v-if="querying" role="status">检索中…</small>
 <button type="button" class="explorer-toggle" aria-label="上一条记录" title="上一条记录（↑）" :disabled="!canPrevious" @click="stepRecord(-1)"><el-icon><ArrowUp/></el-icon></button>
 <button type="button" class="explorer-toggle" aria-label="下一条记录" title="下一条记录（↓）" :disabled="!canNext" @click="stepRecord(1)"><el-icon><ArrowDown/></el-icon></button>
</div></div>
<form v-if="fileName" class="record-path" @submit.prevent="applyRecordPath()">
 <label for="record-path">字段路径</label><el-input id="record-path" v-model="pathInput" :placeholder="activePath?'例如 /payload/id':'全部 · 例如 /payload/id'" :maxlength="4096" :disabled="loading||refreshing"/>
 <el-button size="small" native-type="submit" :disabled="loading||refreshing||pathInput===activePath">筛选</el-button>
 <el-button v-if="activePath" size="small" text :disabled="loading||refreshing" @click="applyRecordPath('')">全部</el-button>
</form>
<div class="table-head"><span>行号</span><span>{{activePath?'字段值预览':'内容预览'}}</span><span>状态</span></div><div class="record-list" tabindex="0" aria-label="记录列表"><button v-for="row in rows" :key="row.line" class="record-row" :class="{selected:selected?.line===row.line,invalid:!row.valid}" @click="selectRow(row)"><span class="line-number">{{String(row.line).padStart(3,'0')}}</span><div><strong>{{!row.valid?'解析异常':mode==='logs'&&row.log?.level?row.log.level:mode==='ai'&&row.roles?row.roles:row.kind}}</strong><p>{{row.pathPreview??(mode==='logs'&&row.log?(row.log.timestamp+' '+row.log.message):row.preview)}}</p></div><span class="status-dot" :class="{error:!row.valid}"></span></button><WorkspaceEmpty v-if="!rows.length" :icon="fileName?'records':'folder'" :title="loading?'正在读取…':query||activePath||status!=='all'?'没有匹配的记录':fileName?'没有可显示的记录':'拖入文件开始阅读'" :hint="loading?'首批记录就绪后会显示在这里':query||activePath||status!=='all'?'试试其他关键词或筛选条件':fileName?'':'也可以从本地打开 JSONL 或 NDJSON'">
 <button v-if="!fileName" class="empty-link" @click="fileInput.click()">选取文件</button>
</WorkspaceEmpty></div><div class="pagination"><span>{{fileName?'每页 100 条':'尚未打开文件'}}</span><el-pagination v-if="count>100&&!loading" size="small" :disabled="refreshing" layout="prev, pager, next" :total="count" :page-size="100" v-model:current-page="page" :pager-count="5" @current-change="requestPage"/></div></section>
<section class="detail"><div class="panel-heading"><strong>记录详情 <span v-if="selected">LINE {{selected.line}}</span></strong><div v-if="selected" class="detail-actions"><el-button text @click="analyzeRecord">分析此行</el-button><el-button text :icon="CopyDocument" :disabled="!selected" @click="copy">复制</el-button></div></div><div class="detail-tabs" role="group" aria-label="记录显示方式"><button v-for="tab in [{value:'tree',label:'树形视图'},{value:'pretty',label:'格式化'},{value:'raw',label:'原始内容'}]" :class="{active:view===tab.value}" :aria-pressed="view===tab.value" :disabled="!selected" @click="view=tab.value">{{tab.label}}</button><span v-if="selected?.valid" class="json-label">JSON</span></div><div class="detail-content"><template v-if="selected"><div v-if="!selected.valid" class="error-notice"><strong>此行不是有效的 JSON</strong><p>{{selected.error}}</p></div><div v-if="largeRecord"><p class="fallback-note">此记录仅预览前 128 Ki 字符。点「分析此行」查看完整结构，或点「复制」复制原始内容。</p><pre>{{selected.raw.slice(0,128*1024)}}</pre></div><JsonNode v-else-if="view==='tree'&&selected.valid" :key="selected.line" :value="selectedValue" label=""/><pre v-else>{{view==='raw'?selected.raw:pretty}}</pre></template><WorkspaceEmpty v-else icon="output" title="记录详情会显示在这里" hint="打开文件后，选中一条记录。"/></div><div class="detail-footer"><span><i :class="{error:selected&&!selected.valid}"></i>{{selected?(selected.valid?'有效 JSON':'无效 JSON'):'等待选择'}}</span><span>{{selected?selected.raw.length.toLocaleString()+' 字符':'—'}}</span></div></section></div></div>
</section></main>
<div v-if="dragging" class="drop-overlay" @dragleave.prevent="dragging=false"><div><el-icon><FolderOpened/></el-icon><h2>放下文件即可打开</h2><p>JSONL / NDJSON · 最大 2 GiB；也支持 JSON</p></div></div>
</div>
</template>
