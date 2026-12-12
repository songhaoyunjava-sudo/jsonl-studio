<script setup>
import {computed,onBeforeUnmount,ref,shallowRef,watch} from 'vue';
import {ElMessage} from 'element-plus';
import AnalysisNode from './AnalysisNode.vue';
import WorkspaceGlyph from './WorkspaceGlyph.vue';
import WorkspaceEmpty from './WorkspaceEmpty.vue';
import {CopyDocument,Download} from '@element-plus/icons-vue';
import {MAX_INPUT} from './json-analysis.js';

const props=defineProps({record:Object});
const INPUT_PREVIEW=128*1024;
const emptyInput=()=>({data:'',preview:'',truncated:false});
const left=shallowRef(emptyInput()),right=shallowRef(emptyInput());
const fileInput=ref(),rightFile=ref(),origin=ref(''),mode=ref('format'),tab=ref('tree'),indent=ref(2);
const document=shallowRef(null),result=shallowRef(null),error=ref(''),pointer=ref(''),nodeError=ref(''),picked=shallowRef(null),output=shallowRef(null);
const busy=ref(false),compact=ref(false),sorted=ref(false),revision=ref(0),openDiff=ref(new Set()),diffDetails=ref(new Map());
const options=computed(()=>({compact:compact.value,sort:sorted.value,indent:indent.value}));
let worker=null,generation=0,sequence=0,pickRequest=0,outputRequest=0;
const pending=new Map(),diffPane=ref(),diffPageBusy=ref(false);
function stopWorker(){
 generation++;
 worker?.terminate();worker=null;
 for(const p of pending.values())p.reject(Object.assign(new Error('分析已取消'),{name:'AbortError'}));
 pending.clear();
}
function clearPick(){pickRequest++;picked.value=null;nodeError.value='';}
function clearResult(){
 stopWorker();busy.value=false;diffPageBusy.value=false;openDiff.value=new Set();diffDetails.value=new Map();document.value=null;
 output.value=null;result.value=null;error.value='';pointer.value='';clearPick();
}
watch(mode,clearResult,{flush:'sync'});
onBeforeUnmount(stopWorker);
function errorText(e){return e.line?`第 ${e.line} 行，第 ${e.column} 列：${e.message}`:e.message;}
function request(action,payload={}){
 if(!worker)return Promise.reject(Object.assign(new Error('分析已取消'),{name:'AbortError'}));
 const id=++sequence;
 return new Promise((resolve,reject)=>{
  pending.set(id,{resolve,reject});
  try{worker.postMessage({id,action,payload});}
  catch(e){pending.delete(id);reject(e);}
 });
}
function updatePreview(side,preview){
 if(preview?.text===undefined)return;
 const target=side==='left'?left:right;
 target.value={...target.value,preview:preview.text,truncated:preview.truncated};
}
async function run(action='validate'){
 clearResult();compact.value=action==='compact';sorted.value=action==='sort';revision.value++;busy.value=true;
 const current=generation;
 try{worker=new Worker(new URL('./json-analysis.worker.js',import.meta.url),{type:'module'});}
 catch{busy.value=false;error.value='当前环境无法启动后台分析任务';return;}
 worker.onmessage=({data})=>{
  if(current!==generation)return;
  const slot=pending.get(data.id);if(!slot)return;
  pending.delete(data.id);
  if(data.error)slot.reject(Object.assign(new Error(data.error.message),data.error));
  else slot.resolve(data.result);
 };
 worker.onerror=()=>{
  if(current!==generation)return;
  clearResult();error.value='分析任务异常中止，请重新打开 JSON';
 };
 try{
  const value=await request('run',{mode:mode.value,left:left.value.data,right:right.value.data});
  if(current!==generation)return;
  updatePreview('left',value.leftPreview);updatePreview('right',value.rightPreview);
  if(value.analysisError){error.value=errorText(value.analysisError);return;}
  if(mode.value==='compare')result.value=value.result;
  else{tab.value=action==='validate'?'tree':'text';document.value=value;}
 }catch(e){if(current===generation)error.value=errorText(e);}
 finally{if(current===generation)busy.value=false;}
}
async function refreshOutput(){
 if(tab.value!=='text'||!document.value)return;
 const current=generation,token=++outputRequest;
 try{const value=await request('formatPreview',{options:options.value});if(current===generation&&token===outputRequest)output.value=value;}
 catch(e){if(current===generation&&token===outputRequest)error.value=errorText(e);}
}
watch([tab,document,options],refreshOutput);
function setSource(side,data){
 const target=side==='left'?left:right;
 const preview=typeof data==='string'?data.slice(0,INPUT_PREVIEW):'';
 target.value={data,preview,truncated:typeof data==='string'&&data.length>INPUT_PREVIEW};
}
function resetInput(value,source){setSource('left',value);origin.value=source;run();}
watch(()=>props.record,entry=>{
 if(entry){mode.value='format';const value=entry.file??entry.raw??'';resetInput(value,entry.label??entry.file?.name??'');}
},{immediate:true});
function loadFile(event,side='left'){
 const file=event.target.files?.[0];event.target.value='';if(!file)return;
 if(file.size>MAX_INPUT){ElMessage.warning('单份 JSON 文件最大 16 MiB');return;}
 if(side==='right'){setSource('right',file);run();}else resetInput(file,file.name);
}
function replaceInput(side){clearResult();setSource(side,'');if(side==='left')origin.value='';}
function applyInput(side,value,element){
 const target=side==='left'?left:right;
 if(value.length>MAX_INPUT){
  element.value=target.value.preview;
  ElMessage.warning('粘贴内容超过 16 Mi UTF-16 代码单元限制');return;
 }
 clearResult();setSource(side,value);element.value=target.value.preview;
 if(side==='left')origin.value='';
}
function updateInput(event,side){applyInput(side,event.target.value,event.target);}
function pasteInput(event,side){
 const target=side==='left'?left:right;
 if(target.value.truncated)return;
 const paste=event.clipboardData?.getData('text/plain');
 const el=event.target;
 if(paste===undefined||el.value.length-(el.selectionEnd-el.selectionStart)+paste.length<=INPUT_PREVIEW)return;
 event.preventDefault();
 applyInput(side,el.value.slice(0,el.selectionStart)+paste+el.value.slice(el.selectionEnd),el);
}
const fetchChildren=(id,offset)=>request('children',{id,offset});
async function select(action,payload){
 clearPick();const current=generation,token=pickRequest;
 try{
  const value=await request(action,{...payload,options:{indent:indent.value}});
  if(current===generation&&token===pickRequest){pointer.value=value.path;picked.value=value;}
 }catch(e){if(current===generation&&token===pickRequest)nodeError.value=e.message;}
}
function locate(path){pointer.value=path;select('path',{path});}
function locateNode(id){select('pick',{id});}
watch(indent,()=>{if(picked.value)locate(picked.value.path);});
async function copyText(value,current=generation){
 try{
  if(window.jsonlDesktop?.copyText)await window.jsonlDesktop.copyText(value);
  else await navigator.clipboard.writeText(value);
  if(current===generation)ElMessage.success('已复制');
 }catch{if(current===generation)ElMessage.warning('剪贴板不可用，请手动选择文本');}
}
async function copyFromWorker(action,payload){
 const current=generation;
 const pendingValue=request(action,payload);
 try{
  if(window.jsonlDesktop?.copyText){
   const value=await pendingValue;
   if(current===generation)await copyText(value,current);
  }else if(navigator.clipboard?.write&&typeof ClipboardItem==='function'){
   // Pass worker output as a promise so Safari observes the original click activation.
   const blob=pendingValue.then(value=>new Blob([value],{type:'text/plain'}));
   blob.catch(()=>{});
   await navigator.clipboard.write([new ClipboardItem({'text/plain':blob})]);
   if(current===generation)ElMessage.success('已复制');
  }else{
   const value=await pendingValue;
   if(current===generation)await copyText(value);
  }
 }catch(e){
  if(current!==generation)return;
  try{await pendingValue;ElMessage.warning('剪贴板不可用，请下载完整结果或手动选择预览文本');}
  catch(analysisError){ElMessage.warning(analysisError.message);}
 }
}
function copyResult(){copyFromWorker('copyResult',{options:options.value});}
function copyNode(){if(picked.value)copyFromWorker('copyNode',{path:picked.value.path,options:{indent:indent.value}});}
async function download(){
 const current=generation;
 try{
  const blob=await request('download',{options:options.value});
  if(current!==generation)return;
  const url=URL.createObjectURL(blob);
  const a=window.document.createElement('a');a.href=url;a.download='analysis.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(e){if(current===generation)ElMessage.warning(e.message);}
}
async function moveDiffPage(delta){
 if(!result.value||diffPageBusy.value)return;
 const offset=result.value.offset+delta*500;
 if(offset<0||offset>=result.value.count)return;
 const current=generation;diffPageBusy.value=true;
 try{
  const next=await request('diffPage',{offset});
  if(current!==generation)return;
  openDiff.value=new Set();diffDetails.value=new Map();result.value=next;
  if(diffPane.value)diffPane.value.scrollTop=0;
 }catch(e){if(current===generation)error.value=errorText(e);}
 finally{if(current===generation)diffPageBusy.value=false;}
}
async function toggleDiff(id,open){
 if(!open){openDiff.value.delete(id);diffDetails.value.delete(id);return;}
 openDiff.value.add(id);
 const current=generation;
 try{const detail=await request('diffDetail',{id});if(current===generation&&openDiff.value.has(id))diffDetails.value.set(id,detail);}
 catch(e){if(current===generation&&openDiff.value.has(id))diffDetails.value.set(id,{left:{text:e.message},right:{text:'—'}});}
}
</script>
<template>
 <section class="content analysis-workspace">
  <div class="page-heading"><div><h1>JSON 分析</h1><p>整理结构、检查语法，保留原始数字精度。</p></div><span class="format-label"><WorkspaceGlyph name="braces"/> JSON</span></div>
  <div class="analysis-switch mode-tabs" role="group" aria-label="分析模式">
   <button :class="{active:mode==='format'}" :aria-pressed="mode==='format'" @click="mode='format'"><WorkspaceGlyph name="braces"/>格式与结构</button>
   <button :class="{active:mode==='compare'}" :aria-pressed="mode==='compare'" @click="mode='compare'"><WorkspaceGlyph name="compare"/>结构对比</button>
  </div>
  <div class="analysis-grid analysis-panes">
   <section class="analysis-card">
    <header><strong><WorkspaceGlyph name="file"/>{{mode==='compare'?'左侧 JSON':'输入 JSON'}}</strong><span v-if="origin" :title="origin">{{origin}}</span><input ref="fileInput" type="file" accept=".json,.txt,application/json" hidden @change="loadFile"><el-button text size="small" class="pane-open" @click="fileInput.click()">打开 JSON</el-button></header>
    <p v-if="left.truncated" class="analysis-note">大文档只显示开头；后台仍处理完整内容。<button type="button" class="text-action" @click="replaceInput('left')">替换为粘贴内容</button></p>
    <textarea :value="left.preview" :readonly="left.truncated" @input="updateInput($event,'left')" @paste="pasteInput($event,'left')" :aria-label="mode==='compare'?'左侧 JSON':'输入 JSON'" placeholder="在这里粘贴 JSON…" spellcheck="false"></textarea>
    <div class="analysis-actions analysis-toolbar" v-if="mode==='format'">
     <el-button type="primary" :disabled="!left.data" @click="run('pretty')"><WorkspaceGlyph name="run"/>格式化</el-button><el-button text :disabled="!left.data" @click="run()">校验</el-button><el-button text :disabled="!left.data" @click="run('compact')">压缩</el-button><el-button text :disabled="!left.data" @click="run('sort')">按键排序</el-button>
     <label class="analysis-indent">缩进 <select v-model.number="indent" aria-label="缩进"><option :value="2">2 空格</option><option :value="4">4 空格</option></select></label>
    </div>
   </section>
   <section v-if="mode==='compare'" class="analysis-card">
    <header><strong><WorkspaceGlyph name="file"/>右侧 JSON</strong><input ref="rightFile" type="file" accept=".json,.txt,application/json" hidden @change="loadFile($event,'right')"><el-button text size="small" @click="rightFile.click()">打开右侧 JSON</el-button></header>
    <p v-if="right.truncated" class="analysis-note">大文档只显示开头；后台仍处理完整内容。<button type="button" class="text-action" @click="replaceInput('right')">替换为粘贴内容</button></p>
    <textarea :value="right.preview" :readonly="right.truncated" @input="updateInput($event,'right')" @paste="pasteInput($event,'right')" aria-label="右侧 JSON" placeholder="粘贴用来比较的 JSON" spellcheck="false"></textarea>
   </section>
   <section v-else class="analysis-card result-pane">
    <header><strong><WorkspaceGlyph name="output"/>分析结果</strong><span v-if="document">{{document.count.toLocaleString()}} 节点 · 深度 {{document.maxDepth}}</span></header>
    <div class="analysis-actions analysis-toolbar results-actions">
     <div class="result-mode mode-tabs" role="group" aria-label="结果显示方式">
      <button type="button" :class="{active:tab==='tree'}" :aria-pressed="tab==='tree'" :disabled="!document" @click="tab='tree'">结构树</button>
      <button type="button" :class="{active:tab==='text'}" :aria-pressed="tab==='text'" :disabled="!document" @click="tab='text'">结果文本</button>
     </div>
     <div v-if="document" class="result-tools">
      <el-button text :icon="CopyDocument" @click="copyResult">复制</el-button>
      <el-button text :icon="Download" @click="download">下载</el-button>
     </div>
    </div>
    <div v-if="!document" class="analysis-empty">
     <WorkspaceEmpty icon="output" :title="busy?'正在分析…':'等待分析'" :hint="busy?'大文件也会在后台处理。':'粘贴或打开 JSON，再选择格式化或校验。'"/>
    </div>
    <template v-else>
     <p v-if="document.duplicates" class="analysis-note" role="status">检测到 {{document.duplicates}} 个重复键，输出会保留它们；歧义路径不可定位。</p>
     <template v-if="tab==='text'">
      <p v-if="output?.truncated" class="analysis-note">仅预览开头 128 Ki 代码单元。下载可获取完整结果；复制有大小限制。</p>
      <textarea readonly :value="output?.text??''" aria-label="结果文本" spellcheck="false"></textarea>
     </template>
     <template v-else>
      <form class="analysis-pointer" @submit.prevent="locate(pointer)">
       <el-input v-model="pointer" placeholder="输入 JSON Pointer，留空表示根" aria-label="JSON Pointer" @input="clearPick"/>
       <el-button native-type="submit">定位</el-button>
      </form>
      <p v-if="nodeError" class="analysis-note" role="alert">{{nodeError}}</p>
      <div class="analysis-tree"><AnalysisNode :key="revision" :node="document.root" :selected="picked?.id" :fetch-children="fetchChildren" @pick="locateNode"/></div>
      <details v-if="picked" class="analysis-extract" open><summary>选中节点</summary><div class="analysis-actions"><strong>选中节点 · {{pointer||'根'}}</strong><el-button size="small" :disabled="!pointer" @click="copyText(pointer)">复制路径</el-button><el-button size="small" @click="copyNode">复制节点</el-button></div><p v-if="picked.truncated" class="analysis-note">仅预览开头；复制有大小限制。</p><textarea readonly :value="picked.text" aria-label="提取节点"></textarea></details>
     </template>
    </template>
   </section>
  </div>
  <div v-if="mode==='compare'" class="analysis-actions analysis-compare-bar"><el-button type="primary" :disabled="!left.data||!right.data" @click="run()"><WorkspaceGlyph name="compare"/>比较 JSON</el-button><span>忽略对象键顺序，数组按下标比较；数字写法不同时列为差异。</span></div>
  <section v-if="mode==='compare'" class="analysis-card analysis-diff" tabindex="0" aria-label="对比结果">
   <header><strong>{{!result?'对比结果':result.count?'发现 '+result.count.toLocaleString()+' 处差异':'两份 JSON 没有差异'}}</strong><span v-if="result&&result.count>500">第 {{result.offset+1}}–{{result.offset+result.changes.length}} 处</span></header>
   <div v-if="!result" class="analysis-empty">执行比较后，在这里查看差异。</div>
   <div v-else ref="diffPane" class="diff-scroll"><details v-for="change in result.changes" :key="change.id" @toggle="toggleDiff(change.id,$event.target.open)">
    <summary><span :class="'diff-'+change.type">{{{added:'新增',removed:'删除',changed:'变更'}[change.type]}}</span><code>{{(change.path||'根节点')+(change.pathTruncated?'…':'')}}</code><code>{{change.left}}</code><code>{{change.right}}</code></summary>
    <div v-if="openDiff.has(change.id)" class="analysis-grid"><pre>{{diffDetails.get(change.id)?.left?.text ?? '加载中…'}}{{diffDetails.get(change.id)?.left?.truncated?'…':''}}</pre><pre>{{diffDetails.get(change.id)?.right?.text ?? '加载中…'}}{{diffDetails.get(change.id)?.right?.truncated?'…':''}}</pre></div>
   </details></div>
   <div v-if="result&&result.count>500" class="analysis-actions" aria-label="差异分页">
    <el-button size="small" :disabled="diffPageBusy||result.offset===0" @click="moveDiffPage(-1)">上一页</el-button>
    <el-button size="small" :disabled="diffPageBusy||result.offset+result.changes.length>=result.count" @click="moveDiffPage(1)">下一页</el-button>
   </div>
  </section>
  <div class="analysis-status">
   <span v-if="error" class="analysis-status-error" role="alert" :title="error" tabindex="0">{{error}}</span>
   <template v-else-if="busy"><span role="status">正在后台分析…</span><el-button size="small" @click="clearResult">取消</el-button></template>
   <span v-else>单个文件最大 16 MiB · 不修改原始文件</span>
  </div>
 </section>
</template>
