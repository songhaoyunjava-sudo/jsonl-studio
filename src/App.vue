<script setup>
import {ref,computed,nextTick,onMounted,onBeforeUnmount} from 'vue';
import {ElMessage} from 'element-plus';
import {FolderOpened,Search,Download,Document,CopyDocument,Close,Files,Lock,Menu,ArrowLeft,ArrowRight} from '@element-plus/icons-vue';
import JsonNode from './JsonNode.vue';
import JsonAnalysis from './JsonAnalysis.vue';
import WorkspaceGlyph from './WorkspaceGlyph.vue';
import WorkspaceEmpty from './WorkspaceEmpty.vue';
import {browserDirectory,fileKind,folderFileKey,preferredRow,sortEntries} from './folder-workspace.js';
import {UNSUPPORTED_DOCUMENT} from '../electron/file-types.mjs';
import {recordPathSegments} from './record-path.js';
import {MAX_INPUT,analyzeJson,formatJson} from './json-analysis.js';
import {MAX_FILE} from './core.js';
import {version as appVersion} from '../package.json';
const workspace=ref('reader'),analysisMode=ref('format'),analysisRecord=ref(null),explorerVisible=ref(false);
const projectUrl='https://github.com/songhaoyunjava-sudo/jsonl-studio';
async function openProjectInfo(event){
 if(!window.jsonlDesktop?.openProjectInfo)return;
 event.preventDefault();
 try{await window.jsonlDesktop.openProjectInfo();}
 catch{ElMessage.warning('无法打开浏览器，请访问 '+projectUrl);}
}
const brandLogo=import.meta.env.BASE_URL+'brand/jsonl-studio.svg';
const openShortcut=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ O':'Ctrl O';
const folder=ref(null),folderInput=ref(),activeFolderFile=ref(''),fileLoading=ref(''),folderOpening=ref(false),fileFilter=ref(''),shownFiles=ref(100);
const folderHeading=ref(),explorerList=ref(),navigating=ref('');
const folderStates=new Map();
const SIDEBAR_DEFAULT=222,SIDEBAR_MIN=190;
const viewportWidth=ref(window.innerWidth),preferredSidebarWidth=ref(SIDEBAR_DEFAULT),sidebarResizing=ref(false);
const sidebarMax=computed(()=>Math.max(SIDEBAR_DEFAULT,Math.min(Math.floor(viewportWidth.value*.55),viewportWidth.value-480)));
const sidebarWidth=computed(()=>Math.min(preferredSidebarWidth.value,sidebarMax.value));
let sidebarDrag=null;
function updateViewport(){viewportWidth.value=window.innerWidth;}
function setSidebarWidth(value){preferredSidebarWidth.value=Math.min(sidebarMax.value,Math.max(SIDEBAR_MIN,Math.round(value)));}
function startSidebarResize(event){
 if(!event.isPrimary||event.button!==0)return;
 event.currentTarget.focus({preventScroll:true});
 sidebarDrag={id:event.pointerId,x:event.clientX,width:sidebarWidth.value};
 sidebarResizing.value=true;
 window.addEventListener('pointermove',moveSidebarResize);
 window.addEventListener('pointerup',stopSidebarResize);
 window.addEventListener('pointercancel',stopSidebarResize);
 window.addEventListener('blur',stopSidebarResize);
 try{event.currentTarget.setPointerCapture(event.pointerId);}catch{}
}
function moveSidebarResize(event){
 if(sidebarDrag?.id===event.pointerId)setSidebarWidth(sidebarDrag.width+event.clientX-sidebarDrag.x);
}
function stopSidebarResize(event){
 if(!sidebarDrag||(event?.pointerId!=null&&sidebarDrag.id!==event.pointerId))return;
 sidebarDrag=null;sidebarResizing.value=false;
 window.removeEventListener('pointermove',moveSidebarResize);
 window.removeEventListener('pointerup',stopSidebarResize);
 window.removeEventListener('pointercancel',stopSidebarResize);
 window.removeEventListener('blur',stopSidebarResize);
}
function resizeSidebarWithKey(event){
 const values={ArrowLeft:sidebarWidth.value-24,ArrowRight:sidebarWidth.value+24,Home:SIDEBAR_MIN,End:sidebarMax.value,Enter:SIDEBAR_DEFAULT};
 if(!Object.hasOwn(values,event.key))return;
 event.preventDefault();setSidebarWidth(values[event.key]);
}
let pathRevision=0;
let browserFolder=null;
let folderOperation=0,directoryOperation=0,restoreLine;
const requestedLine=ref();
function switchWorkspace(value){workspace.value=value;explorerVisible.value=false;}
function rememberFile(){
 if(activeFolderFile.value&&fileKind(fileName.value)!=='json'&&fileName.value){
  const line=requestedLine.value??selected.value?.line??restoreLine;
  folderStates.set(activeFolderFile.value,{query:query.value,status:status.value,page:page.value,pathRevision,view:view.value,line});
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
 stopWatch();clearTimeout(timer);priorSearch=null;manualSearch.value=false;worker?.terminate();worker=null;releaseNative(activeNative);activeNative=null;
 sequence++;detailSequence++;
}
function clearReader(){
 fileName.value='';fileSize.value=0;loading.value=false;querying.value=false;rows.value=[];selected.value=null;
 total.value=0;valid.value=0;count.value=0;page.value=1;restoreLine=undefined;requestedLine.value=undefined;
}
function openDocument(file,id='',source=null){
 if(!file&&!source)return false;
 const name=(file??source).name,kind=fileKind(name);
 if(!kind){ElMessage.warning(UNSUPPORTED_DOCUMENT);return false;}
 if(kind!=='json'){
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

async function materializeJson(source){
 const chunks=[];
 for(let offset=0;offset<source.size;offset+=4*1024**2){
  chunks.push(await native().readRange(source,offset,Math.min(4*1024**2,source.size-offset)));
 }
 return new File(chunks,source.name,{lastModified:source.lastModified});
}
async function openNativeDocument(pick){
 const operation=++folderOperation;fileLoading.value='';
 let source;
 try{
  source=await pick();
  if(!source||operation!==folderOperation)return;
  const file=fileKind(source.name)==='json'?await materializeJson(source):null;
  if(operation===folderOperation)openDocument(file,'',file?null:source);
 }catch(error){if(operation===folderOperation)ElMessage.error('无法打开文件：'+error.message);}
 finally{if(source&&activeNative?.id!==source.id)releaseNative(source);}
}
async function chooseFile(){
 if(!native()?.openDocument){fileInput.value.click();return;}
 await openNativeDocument(native().openDocument);
}
let removeExternalListener,externalDrain=false,externalAgain=false;
async function drainExternalDocuments(){
 externalAgain=true;
 if(externalDrain||!native()?.takeExternalDocument)return;
 externalDrain=true;
 try{
  do {
   externalAgain=false;
   for(;;){
    const result=await native().takeExternalDocument();
    if(result.done)break;
    if(result.error){ElMessage.warning(result.error);continue;}
    await openNativeDocument(()=>result.source);
   }
  } while(externalAgain);
 }catch(error){ElMessage.error('无法打开文件：'+error.message);}
 finally{externalDrain=false;}
}
onMounted(()=>{
 removeExternalListener=native()?.onExternalDocument?.(drainExternalDocuments);
 void drainExternalDocuments();
});
onBeforeUnmount(()=>removeExternalListener?.());
function analyzeRecord(){if(selected.value&&!incompleteRecord.value){analysisRecord.value={raw:selected.value.raw,label:fileName.value+' · 第 '+selected.value.line+' 行'};switchWorkspace('analysis');}}
const fileInput=ref(),searchInput=ref(),fileName=ref(''),fileSize=ref(0),loading=ref(false),progress=ref(0),rows=ref([]),total=ref(0),valid=ref(0),count=ref(0),query=ref(''),status=ref('all'),page=ref(1),selected=ref(null),view=ref('tree'),dragging=ref(false),querying=ref(false);
const searchDraft=ref(''), manualSearch=ref(false), searchProgress=ref(0);
const isLargeSearch=computed(()=>fileSize.value>=32*1024**2);
let priorSearch=null;
const partialReady=ref(false),following=ref(false),watchSource=ref(''),watchStatus=ref(''),refreshing=ref(false);
const followTail=ref(false),pendingFollowUpdates=ref(false),appendOnly=ref(false);
let worker,activeNative=null,sequence=0,detailSequence=0,timer,watchTimer,watchHandle,previousSnapshot,watchGeneration=0;
function stopWatch(){clearInterval(watchTimer);watchGeneration++;watchFailures=0;watchHandle=null;following.value=false;followTail.value=false;pendingFollowUpdates.value=false;watchSource.value='';watchStatus.value='';refreshing.value=false;}
function snapshot(file,source=null,forceRebuild=false){
 const current=file??source;
 fileSize.value=current.size;
 previousSnapshot={size:current.size,lastModified:current.lastModified,identity:current.identity,revision:current.revision};
 refreshing.value=true;
 worker.postMessage({type:'update',forceRebuild,...(source?{source}:{file})});
}
let probing=false,watchChoice=0,watchFailures=0;
async function pollWatch(forceRebuild=false){
 if((!watchSource.value&&!activeNative)||(!following.value&&!forceRebuild)||refreshing.value||loading.value||manualSearch.value||probing||!worker)return;
 const generation=watchGeneration;probing=true;
 try{
  let file,source;
  if(watchSource.value==='desktop'||(!watchSource.value&&activeNative)){
   if(!activeNative)return;
   source=await native().probe(activeNative.id);
  }else file=await watchHandle.getFile();
  if(generation!==watchGeneration||manualSearch.value||(!following.value&&!forceRebuild))return;
  const cur=file??source,prev=previousSnapshot;
  if(!cur){watchStatus.value='等待日志文件重新出现…';return;}
  if(forceRebuild||!prev||cur.size!==prev.size||cur.lastModified!==prev.lastModified||cur.revision!==prev.revision||cur.identity!==prev.identity){
   const rebuild=forceRebuild||!appendOnly.value;
   snapshot(file,source,rebuild);watchStatus.value=rebuild?'正在重建索引…':'正在检查追加或文件变更…';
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
  else{
   [handle]=await window.showOpenFilePicker({multiple:false});file=await handle.getFile();
   if(!fileKind(file.name))throw new Error(UNSUPPORTED_DOCUMENT);
   if(fileKind(file.name)==='json')throw new Error('普通 JSON 不能跟随，请用「打开文件」查看');
  }
  if(request!==watchChoice||operation!==folderOperation)return;
  if(!openFile(file,'',source))return;
  startFollowing(file,source,handle);
 }catch(error){if(error.name!=='AbortError')ElMessage.warning('无法跟随文件：'+error.message+'。可改用手动打开文件。');}
 finally{if(source?.id&&activeNative?.id!==source.id)releaseNative(source);}
}
function resumeTail(){
 followTail.value=true;pendingFollowUpdates.value=false;
 if(following.value)watchStatus.value='正在跟随最新记录';
 requestPage();
}
function browsePage(){
 followTail.value=false;requestPage();
}
function browseRow(row){
 const wasFollowing=following.value&&followTail.value;
 followTail.value=false;selectRow(row);
 if(wasFollowing&&querying.value)requestPage();
}
function changeFollowMode(){
 if(!appendOnly.value)void pollWatch(true);
}
function startFollowing(file,source,handle){
  watchHandle=handle;watchSource.value=source?'desktop':'browser';following.value=true;followTail.value=true;pendingFollowUpdates.value=false;
  const cur=file??source;
  previousSnapshot={size:cur.size,lastModified:cur.lastModified,identity:cur.identity,revision:cur.revision};
  watchStatus.value=appendOnly.value?'每 2 秒检查，按纯追加增量索引':'每 2 秒检查，文件变动时重建索引';
  watchTimer=setInterval(pollWatch,2000);
  void pollWatch();
  if(!refreshing.value)requestPage();
}
const choosingWatch=ref(false);
async function setFollow(enabled){
 if(choosingWatch.value)return;
 if(!enabled){following.value=false;watchStatus.value='已暂停，开启后继续';return;}
 if(watchSource.value){
  following.value=true;resumeTail();void pollWatch();return;
 }
 if(activeNative){startFollowing(null,activeNative);return;}
 choosingWatch.value=true;
 try{await watchFile();}finally{choosingWatch.value=false;}
}
const largeRecord=computed(()=>(selected.value?.raw?.length??0)>256*1024);
const incompleteRecord=computed(()=>!!selected.value?.truncated||selected.value?.issue==='encoding');
const treeRecord=computed(()=>{
 if(!selected.value?.valid||largeRecord.value)return null;
 try{return analyzeJson(selected.value.raw).root;}catch{return null;}
});
const pretty=computed(()=>{
 if(!treeRecord.value)return selected.value?.raw||'';
 try{return formatJson(treeRecord.value);}catch{return selected.value.raw;}
});
const recordStatus=row=>row?.valid?'有效 JSON':({size:'单行超限',depth:'嵌套超限',encoding:'编码异常'}[row?.issue]??'JSON 语法错误');
const sizeLabel=computed(()=>fileSize.value>=1024**3?(fileSize.value/1024**3).toFixed(2)+' GiB':fileSize.value>=1024**2?(fileSize.value/1024**2).toFixed(1)+' MiB':(fileSize.value/1024).toFixed(1)+' KiB');
const errorCount=computed(()=>total.value-valid.value);
const jumpLine=ref(''),pathInput=ref(''),activePath=ref('');
function applyRecordPath(value=pathInput.value){
 if(!fileName.value||loading.value||refreshing.value||manualSearch.value)return;
 const path=String(value);
 try{recordPathSegments(path);}catch(e){ElMessage.warning(e.message);return;}
 pathInput.value=path;
 if(path===activePath.value)return;
 clearTimeout(timer);activePath.value=path;pathRevision++;page.value=1;requestPage();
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
  if(data.type==='query-progress'&&data.id===sequence&&manualSearch.value)searchProgress.value=data.percent;
  if(data.type==='partial'&&loading.value&&!query.value&&!activePath.value&&status.value==='all'&&page.value===1&&restoreLine==null){
   partialReady.value=data.rows.length>0;rows.value=data.rows;count.value=data.count;total.value=data.count;valid.value=data.valid;
   if(data.rows[0]&&!selected.value)selectRow(data.rows[0]);
  }
  if(data.type==='loaded'){
   total.value=data.count;valid.value=data.valid;loading.value=false;refreshing.value=false;partialReady.value=false;
   if(watchSource.value&&following.value){
    watchFailures=0;
    if(data.mode==='append')watchStatus.value='已增量索引 '+data.addedBytes.toLocaleString()+' 字节';
    if(data.mode==='rebuild')watchStatus.value='当前文件已重建索引';
    if(!followTail.value&&['append','rebuild'].includes(data.mode))pendingFollowUpdates.value=true;
    if(data.mode==='unchanged')watchStatus.value='文件内容未变化';
   }
   if(!following.value&&data.mode==='rebuild')watchStatus.value='当前文件已重建索引';
   requestPage();
  }
  if(data.type==='jump-missing'&&data.id===sequence){
   querying.value=false;ElMessage.warning(data.filtered?'该行不符合当前字段路径筛选':'该行为空白行，或行号已超出文件范围');return;
  }
  if(data.type==='page'&&data.id===sequence){
   if(data.jumpLine!=null){
    searchDraft.value=query.value='';status.value='all';restoreLine=data.jumpLine;jumpLine.value='';
    if(following.value){followTail.value=false;watchStatus.value='正在查看指定行，仍跟随文件变动';}
   }
   rows.value=data.rows;count.value=data.count;page.value=data.page;querying.value=false;manualSearch.value=false;priorSearch=null;
   const row=preferredRow(rows.value,restoreLine??requestedLine.value??selected.value?.line,following.value&&followTail.value);
   restoreLine=undefined;if(row)selectRow(row);else{selected.value=null;requestedLine.value=undefined;}
  }
  if(data.type==='detail'&&data.id===detailSequence){
   selected.value=data.row;requestedLine.value=data.row?.line;
   nextTick(()=>document.querySelector('.record-row.selected')?.scrollIntoView({block:'nearest',inline:'nearest'}));
  }
  if(data.type==='error'){
   const duringRead=['load','update'].includes(data.operation)||(data.operation==null&&(loading.value||refreshing.value));
   if(duringRead){loading.value=false;querying.value=false;refreshing.value=false;partialReady.value=false;}
   if(!duringRead&&['query','jump'].includes(data.operation)&&data.id===sequence){if(manualSearch.value)cancelSearch();else querying.value=false;}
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
 const samePath=saved?.pathRevision===pathRevision;
 page.value=samePath?saved.page:1;searchDraft.value=query.value=saved?.query??'';status.value=saved?.status??'all';
 if(saved)view.value=saved.view;
 restoreLine=samePath?saved.line:undefined;requestedLine.value=undefined;
 worker.postMessage({type:'load',...(source?{source}:{file})});return true;
}
function cancelLoad(){
 folderOperation++;fileLoading.value='';disposeReader();clearReader();partialReady.value=false;activeFolderFile.value='';
 ElMessage.info('已取消读取');
}
function requestPage(){if(!worker||loading.value||refreshing.value)return;detailSequence++;querying.value=true;worker.postMessage({type:'query',id:++sequence,query:query.value,status:status.value,path:activePath.value,page:page.value,reportProgress:manualSearch.value,tail:following.value&&followTail.value});}
function goToLine(){
 if(!worker||!fileName.value||loading.value||refreshing.value||querying.value)return;
 const input=String(jumpLine.value).trim();
 const line=Number(input);
 if(!/^\d+$/.test(input)||!Number.isSafeInteger(line)||line<1){ElMessage.warning('请输入从 1 开始的文件行号');return;}
 clearTimeout(timer);detailSequence++;querying.value=true;
 worker.postMessage({type:'jump',id:++sequence,line,path:activePath.value});
}
function searchInputChanged(){
 if(loading.value||refreshing.value||isLargeSearch.value)return;
 query.value=searchDraft.value;clearTimeout(timer);page.value=1;querying.value=true;sequence++;timer=setTimeout(requestPage,180);
}
function submitSearch(){
 if(!worker||loading.value||refreshing.value||querying.value||query.value===searchDraft.value)return;
 clearTimeout(timer);priorSearch={query:query.value,page:page.value};manualSearch.value=true;searchProgress.value=0;
 query.value=searchDraft.value;page.value=1;requestPage();
}
function cancelSearch(){
 if(!priorSearch)return;
 searchDraft.value=query.value=priorSearch.query;page.value=priorSearch.page;priorSearch=null;
 worker?.postMessage({type:'cancel-query',id:++sequence});
 manualSearch.value=false;querying.value=false;
}
function setStatus(value){if(loading.value||refreshing.value||manualSearch.value)return;status.value=value;page.value=1;requestPage();}
function selectRow(row){requestedLine.value=row.line;worker?.postMessage({type:'detail',id:++detailSequence,line:row.line});}
function dropped(event){dragging.value=false;openDocument(event.dataTransfer.files[0]);}
async function copy(){
 if(!selected.value)return;
 const preview=incompleteRecord.value;
 const value=preview||view.value==='raw'?selected.value.raw:pretty.value;
 try{
  if(window.jsonlDesktop?.copyText)await window.jsonlDesktop.copyText(value);
  else await navigator.clipboard.writeText(value);
  ElMessage.success(preview?'已复制预览，不是原始记录':'已复制当前记录');
 }catch{ElMessage.warning('剪贴板不可用，请在原始视图中手动选择文本');}
}
function exportRows(){if(!querying.value&&!loading.value&&!refreshing.value)worker?.postMessage({type:'export',filters:{query:query.value,status:status.value,path:activePath.value}});}
function keys(e){if(e.key==='Escape'&&explorerVisible.value){explorerVisible.value=false;return;}if((e.ctrlKey||e.metaKey)&&e.key==='o'){e.preventDefault();void chooseFile();return;}if(workspace.value!=='reader')return;if((e.ctrlKey||e.metaKey)&&e.key==='f'){e.preventDefault();searchInput.value?.focus();}}
onMounted(()=>{window.addEventListener('keydown',keys);window.addEventListener('resize',updateViewport);});onBeforeUnmount(()=>{stopSidebarResize();disposeReader();window.removeEventListener('keydown',keys);window.removeEventListener('resize',updateViewport);clearTimeout(timer);});
</script>
<template>
<div class="app-shell" :class="{'sidebar-resizing':sidebarResizing}" :style="{'--sidebar-width':sidebarWidth+'px'}" @dragover.prevent="dragging=Array.from($event.dataTransfer.types).includes('Files')" @dragleave.self="dragging=false" @drop.prevent="dropped($event)">
<input ref="fileInput" type="file" hidden @change="openDocument($event.target.files[0]);$event.target.value=''">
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
 <div class="sidebar-bottom"><span><el-icon><Lock/></el-icon> 仅本机处理</span><span class="sidebar-version">v{{appVersion}}</span></div>
</aside>
<div class="sidebar-splitter" role="separator" tabindex="0" aria-label="调整文件面板宽度" aria-controls="workspace-sidebar"
 aria-orientation="vertical" :aria-valuemin="SIDEBAR_MIN" :aria-valuemax="sidebarMax" :aria-valuenow="sidebarWidth"
 title="拖动调整宽度；双击恢复默认宽度"
 @pointerdown="startSidebarResize" @lostpointercapture="stopSidebarResize" @dblclick="setSidebarWidth(SIDEBAR_DEFAULT)"
 @keydown="resizeSidebarWithKey"></div>
<main class="main">
 <header class="topbar" :class="{'analysis-topbar':workspace==='analysis'}">
  <button class="explorer-toggle mobile-explorer" aria-label="显示文件面板" aria-controls="workspace-sidebar" :aria-expanded="explorerVisible" @click="explorerVisible=!explorerVisible"><el-icon><Menu/></el-icon></button>
  <div v-if="workspace==='reader'" class="breadcrumb"><span class="workbench-dot" aria-hidden="true"></span><b>本地工作区</b></div>
  <div v-if="workspace==='analysis'" class="analysis-header">
   <h1 id="analysis-title">JSON 分析</h1>
  <div class="analysis-switch mode-tabs" role="group" aria-label="分析模式">
   <button :class="{active:analysisMode==='format'}" :aria-pressed="analysisMode==='format'" @click="analysisMode='format'"><WorkspaceGlyph name="braces"/>格式与结构</button>
   <button :class="{active:analysisMode==='compare'}" :aria-pressed="analysisMode==='compare'" @click="analysisMode='compare'"><WorkspaceGlyph name="compare"/>结构对比</button>
  </div>
  </div>
  <div class="desktop-actions"><a class="explorer-toggle project-info" :href="projectUrl" target="_blank" rel="noopener noreferrer" aria-label="软件介绍，在浏览器打开 GitHub" title="软件介绍 · GitHub" @click="openProjectInfo"><span aria-hidden="true">?</span></a><el-button type="primary" class="open-document" @click="chooseFile"><WorkspaceGlyph name="folder"/>打开文件 <kbd>{{openShortcut}}</kbd></el-button></div>
 </header>
 <JsonAnalysis v-show="workspace==='analysis'" v-model:mode="analysisMode" :record="analysisRecord"/>
 <section v-show="workspace==='reader'" class="content reader-workspace">
 <div class="reader-heading">
  <div v-if="fileName" class="file-info"><h1 :title="fileName">{{fileName}}</h1><span>{{sizeLabel}}</span></div>
  <label class="follow-control"><span>跟随文件</span><el-switch :model-value="following" aria-label="跟随文件" :disabled="choosingWatch||loading||manualSearch" @change="setFollow"/></label>
 </div>
<div v-if="loading" class="loading-card"><h3>{{partialReady?'可阅读首屏，仍在建立全文件索引…':'正在构建文件索引…'}}</h3><el-progress :percentage="progress"/><el-button @click="cancelLoad">取消读取</el-button></div>
<div v-if="watchSource||activeNative" class="follow-status">
 <span v-if="watchStatus" role="status">{{watchStatus}}</span>
 <span v-if="following&&!followTail"> · {{pendingFollowUpdates?'文件有更新':'正在浏览，自动跳转已暂停'}}</span>
 <el-button v-if="following&&!followTail" text size="small" :disabled="refreshing||manualSearch" @click="resumeTail">回到末尾</el-button>
 <el-button text size="small" :disabled="refreshing||loading||manualSearch" @click="pollWatch(true)">重建索引</el-button>
 <label v-if="watchSource" title="仅用于从不改写既有内容的日志；中间改写可能需重建索引">
  <input v-model="appendOnly" type="checkbox" :disabled="refreshing||loading||manualSearch" @change="changeFollowMode"> 仅追加模式
 </label>
</div>
<div class="reader"><div class="toolbar" :class="{'toolbar-idle':!fileName}"><span v-if="!fileName" class="toolbar-caption"><WorkspaceGlyph name="records"/>记录工作区</span><el-input ref="searchInput" v-model="searchDraft" :prefix-icon="Search" :placeholder="isLargeSearch ? '输入后按回车搜索' : '搜索任意字段或内容…'" :maxlength="4096" clearable :disabled="!fileName||loading||refreshing||manualSearch" @input="searchInputChanged" @keydown.enter.prevent="submitSearch" aria-label="搜索记录"/><el-button v-if="isLargeSearch" :disabled="loading||refreshing||querying||searchDraft===query" @click="submitSearch">搜索</el-button><div class="filters"><button v-for="item in [{value:'all',label:'全部'},{value:'valid',label:'有效'},{value:'errors',label:'异常'}]" :class="{active:status===item.value}" :aria-pressed="status===item.value" :disabled="!fileName||loading||refreshing||manualSearch" @click="setStatus(item.value)">{{item.label}}<span v-if="fileName&&!activePath&&!query" class="filter-count">{{(item.value==='all'?total:item.value==='valid'?valid:errorCount).toLocaleString()}}</span></button></div><form class="line-jump" v-if="fileName" @submit.prevent="goToLine">
 <el-input v-model="jumpLine" aria-label="目标行号" placeholder="行号" inputmode="numeric" :maxlength="10" :disabled="loading||refreshing||querying"/>
 <el-button native-type="submit" title="按原始行号定位；保留字段路径，成功时重置文字和状态筛选并暂停自动追尾" :disabled="!jumpLine||loading||refreshing||querying">跳转</el-button>
</form><el-button :icon="Download"  :disabled="!count||querying||loading||refreshing" @click="exportRows">导出结果</el-button></div>
<div class="reader-panels"><section class="records"><div class="panel-heading"><strong>记录 <span v-if="fileName">{{count.toLocaleString()}}</span></strong><small v-if="querying" role="status">{{manualSearch?'正在扫描文件 · '+searchProgress+'%':'检索中…'}}</small><el-button v-if="manualSearch" text size="small" @click="cancelSearch">取消搜索</el-button></div>
<form v-if="fileName" class="record-path" @submit.prevent="applyRecordPath()">
 <label for="record-path">字段路径</label><el-input id="record-path" v-model="pathInput" :placeholder="activePath?'例如 /payload/id':'全部 · 例如 /payload/id'" :maxlength="4096" :disabled="loading||refreshing"/>
 <el-button size="small" native-type="submit" :disabled="loading||refreshing||manualSearch||pathInput===activePath">筛选</el-button>
 <el-button v-if="activePath||pathInput" size="small" text :disabled="loading||refreshing" @click="applyRecordPath('')">清除</el-button>
</form>
<div class="table-head"><span>行号</span><span>{{activePath?'字段值预览':'内容预览'}}</span><span>状态</span></div><div class="record-list" tabindex="0" aria-label="记录列表"><button v-for="row in rows" :key="row.line" class="record-row" :class="{selected:selected?.line===row.line,invalid:!row.valid}" @click="browseRow(row)"><span class="line-number">{{String(row.line).padStart(3,'0')}}</span><span class="record-preview">{{row.pathPreview??(row.log?.message?[row.log.timestamp,row.log.level,row.log.message].filter(Boolean).join(' '):row.preview)}}</span><span class="status-dot" :class="{error:!row.valid}" role="img" :aria-label="recordStatus(row)" :title="recordStatus(row)"></span></button><WorkspaceEmpty v-if="!rows.length" :icon="fileName?'records':'folder'" :title="loading?'正在读取…':query||activePath||status!=='all'?'没有匹配的记录':fileName?'没有可显示的记录':'拖入文件开始阅读'" :hint="loading?'首批记录就绪后会显示在这里':query||activePath||status!=='all'?'试试其他关键词或筛选条件':fileName?'':'也可以从本地打开 JSONL 或 NDJSON'">
 <button v-if="!fileName" class="empty-link" @click="chooseFile">选取文件</button>
</WorkspaceEmpty></div><div class="pagination"><span>{{fileName?'每页 100 条':'尚未打开文件'}}</span><el-pagination v-if="count>100&&!loading" size="small" :disabled="refreshing||manualSearch" layout="prev, pager, next" :total="count" :page-size="100" v-model:current-page="page" :pager-count="5" @current-change="browsePage"/></div></section>
<section class="detail"><div class="panel-heading"><strong>记录详情 <span v-if="selected">LINE {{selected.line}}</span></strong><div v-if="selected" class="detail-actions"><el-button text :disabled="incompleteRecord" @click="analyzeRecord">分析此行</el-button><el-button text :icon="CopyDocument" :disabled="!selected" @click="copy">{{incompleteRecord?'复制预览':'复制'}}</el-button></div></div><div class="detail-tabs" role="group" aria-label="记录显示方式"><button v-for="tab in [{value:'tree',label:'树形视图'},{value:'pretty',label:'格式化'},{value:'raw',label:'原始内容'}]" :class="{active:view===tab.value}" :aria-pressed="view===tab.value" :disabled="!selected" @click="view=tab.value">{{tab.label}}</button><span v-if="selected?.valid" class="json-label">JSON</span></div><div class="detail-content"><template v-if="selected"><div v-if="!selected.valid" class="error-notice"><strong>{{recordStatus(selected)}}</strong><p>{{selected.error}}</p></div><div v-if="largeRecord"><p class="fallback-note">此记录仅预览前 128 Ki 字符。{{incompleteRecord?'可通过「导出结果」保留原始字节。':'点「分析此行」查看完整结构，或点「复制」复制原始内容。'}}</p><pre>{{selected.raw.slice(0,128*1024)}}</pre></div><JsonNode v-else-if="view==='tree'&&treeRecord" :key="selected.line" :node="treeRecord"/><template v-else><p v-if="selected.valid&&!treeRecord&&view!=='raw'" class="fallback-note">此记录超过结构化预览上限，显示原始内容。</p><pre>{{view==='raw'?selected.raw:pretty}}</pre></template></template><WorkspaceEmpty v-else icon="output" title="记录详情会显示在这里" hint="打开文件后，选中一条记录。"/></div><div class="detail-footer"><span><i :class="{error:selected&&!selected.valid}"></i>{{selected?recordStatus(selected):'等待选择'}}</span><span>{{selected?(incompleteRecord?'预览 ':'')+selected.raw.length.toLocaleString()+' 字符':'—'}}</span></div></section></div></div>
</section></main>
<div v-if="dragging" class="drop-overlay" @dragleave.prevent="dragging=false"><div><el-icon><FolderOpened/></el-icon><h2>放下文件即可打开</h2><p>JSONL / NDJSON · 最大 2 GiB；也支持 JSON</p></div></div>
</div>
</template>
