<script setup>
import {computed,ref,shallowRef,watch} from 'vue';
import {ElMessage} from 'element-plus';
import AnalysisNode from './AnalysisNode.vue';
import {MAX_INPUT,analyzeJson,formatJson,findPointer,diffJson,previewNode} from './json-analysis.js';
const props=defineProps({record:Object});
const demo='{"request_id":9223372036854775807,"data":{"name":"示例","items":[{"id":1,"price":0.1234567890123456789}]},"ok":true}';
const input=ref(''),other=ref(''),fileInput=ref(),rightFile=ref(),origin=ref(''),mode=ref('format'),tab=ref('tree'),indent=ref(2);
const document=shallowRef(null),result=shallowRef(null),error=ref(''),pointer=ref(''),nodeError=ref(''),picked=shallowRef(null),compact=ref(false),sorted=ref(false),revision=ref(0),openDiff=ref(new Set());
let fileRequest=0;
const output=computed(()=>document.value?formatJson(document.value.root,{compact:compact.value,sort:sorted.value,indent:indent.value}):'');
const extracted=computed(()=>picked.value?formatJson(picked.value,{indent:indent.value}):'');
function clearResult(){openDiff.value=new Set();document.value=null;result.value=null;error.value='';pointer.value='';picked.value=null;nodeError.value='';}
watch([input,other,mode],clearResult,{flush:'sync'});
function errorText(e){return e.line?`第 ${e.line} 行，第 ${e.column} 列：${e.message}`:e.message;}
function run(action='validate'){
 clearResult();compact.value=action==='compact';sorted.value=action==='sort';revision.value++;
 let parsed;
 try{parsed=analyzeJson(input.value);}catch(e){error.value=(mode.value==='compare'?'左侧：':'')+errorText(e);return;}
 if(mode.value==='compare'){
  let right;
  try{right=analyzeJson(other.value);}catch(e){error.value='右侧：'+errorText(e);return;}
  try{result.value=diffJson(parsed,right);}catch(e){error.value=errorText(e);}
 }else{
  document.value=parsed;tab.value=action==='validate'?'tree':'text';
 }
}
function resetInput(value,source){
 fileRequest++;
 input.value=value;origin.value=source;run();
}
watch(()=>props.record,entry=>{if(entry){mode.value='format';resetInput(entry.raw,entry.label);}}, {immediate:true});
function loadDemo(){
 mode.value='format';resetInput(demo,'内置示例');
}
async function loadFile(event,side='left'){
 const file=event.target.files?.[0];event.target.value='';
 if(!file)return;
 if(file.size>MAX_INPUT){ElMessage.warning('单份 JSON 文件最大 2 MiB');return;}
 const request=++fileRequest;
 try{
  const value=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  if(request===fileRequest){if(side==='right'){other.value=value;run();}else resetInput(value,file.name);}
 }catch{if(request===fileRequest)ElMessage.error('读取失败，请选择 UTF-8 JSON 文件');}
}
function updateInput(value){fileRequest++;input.value=value;origin.value='';}
function locate(path){
 pointer.value=path;nodeError.value='';picked.value=null;
 try{if(document.value)picked.value=findPointer(document.value.root,path);}catch(e){nodeError.value=e.message;}
}
async function copy(value){
 try{await navigator.clipboard.writeText(value);ElMessage.success('已复制');}
 catch{ElMessage.warning('剪贴板不可用，请手动选择文本');}
}
function download(){
 const url=URL.createObjectURL(new Blob([output.value],{type:'application/json'}));
 const a=window.document.createElement('a');a.href=url;a.download='analysis.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function diffDetail(node){if(!node)return '—';return formatJson(node,{indent:2});}
</script>

<template>
 <section class="content analysis-workspace">
  <div class="page-heading"><div><div class="eyebrow">JSON WORKBENCH</div><h1>JSON 分析<span>。</span></h1><p>检查结构、保留数字精度，或定位两份 JSON 的差异。</p></div>
   <div class="analysis-actions"><input ref="fileInput" type="file" accept=".json,.txt,application/json" hidden @change="loadFile"><el-button @click="loadDemo">载入示例</el-button><el-button @click="fileInput.click()">打开 JSON</el-button></div>
  </div>
  <div class="analysis-switch mode-tabs" aria-label="分析模式">
   <button :class="{active:mode==='format'}" @click="mode='format'">格式与结构</button>
   <button :class="{active:mode==='compare'}" @click="mode='compare'">结构对比</button>
  </div>
  <div class="analysis-grid">
   <section class="analysis-card">
    <header><strong>{{mode==='compare'?'左侧 JSON':'输入 JSON'}}</strong><span v-if="origin">{{origin}}</span></header>
    <textarea :value="input" @input="updateInput($event.target.value)" :aria-label="mode==='compare'?'左侧 JSON':'输入 JSON'" placeholder="粘贴一份 JSON 文档，或从阅读器带入一条记录" spellcheck="false"></textarea>
    <div class="analysis-actions analysis-toolbar" v-if="mode==='format'">
     <el-button type="primary" @click="run('pretty')">格式化</el-button><el-button @click="run()">校验</el-button><el-button @click="run('compact')">压缩</el-button><el-button @click="run('sort')">按键排序</el-button>
     <label class="analysis-indent">缩进 <select v-model.number="indent" aria-label="缩进"><option :value="2">2 空格</option><option :value="4">4 空格</option></select></label>
    </div>
   </section>
   <section v-if="mode==='compare'" class="analysis-card">
    <header><strong>右侧 JSON</strong><input ref="rightFile" type="file" accept=".json,.txt,application/json" hidden @change="loadFile($event,'right')"><el-button size="small" @click="rightFile.click()">打开右侧 JSON</el-button></header>
    <textarea  :value="other" @input="fileRequest++;other=$event.target.value" aria-label="右侧 JSON" placeholder="粘贴用来比较的 JSON" spellcheck="false"></textarea>
   </section>
   <section v-else class="analysis-card">
    <header><strong>分析结果</strong><span v-if="document">{{document.count.toLocaleString()}} 节点 · 深度 {{document.maxDepth}}</span></header>
    <div v-if="!document" class="analysis-empty">格式化或校验后，从这里查看输出。</div>
    <template v-else>
     <div class="analysis-actions analysis-toolbar results-actions">
      <el-button :type="tab==='tree'?'primary':'default'" @click="tab='tree'">结构树</el-button><el-button :type="tab==='text'?'primary':'default'" @click="tab='text'">结果文本</el-button><el-button @click="copy(output)">复制结果</el-button><el-button @click="download">下载 JSON</el-button>
     </div>
     <p v-if="document.duplicates" class="analysis-note" role="status">检测到 {{document.duplicates}} 个重复键，输出会保留它们；歧义路径不可定位。</p>
     <textarea v-if="tab==='text'" readonly :value="output" aria-label="结果文本" spellcheck="false"></textarea>
     <template v-else>
      <form class="analysis-pointer" @submit.prevent="locate(pointer)">
       <el-input v-model="pointer" placeholder="/data/items/0/id（留空表示根）" aria-label="JSON Pointer" @input="picked=null;nodeError=''"/>
       <el-button native-type="submit">定位</el-button>
      </form>
      <p v-if="nodeError" class="analysis-note" role="alert">{{nodeError}}</p>
      <div class="analysis-tree"><AnalysisNode :key="revision" :node="document.root" :selected="picked?pointer:undefined" @pick="locate"/></div>
      <div v-if="picked" class="analysis-extract"><div class="analysis-actions"><strong>选中节点 · {{pointer||'根'}}</strong><el-button size="small" :disabled="!pointer" @click="copy(pointer)">复制路径</el-button><el-button size="small" @click="copy(extracted)">复制节点</el-button></div><textarea readonly :value="extracted" aria-label="提取节点"></textarea></div>
     </template>
    </template>
   </section>
  </div>
  <div v-if="mode==='compare'" class="analysis-actions analysis-compare-bar"><el-button type="primary" @click="run()">比较 JSON</el-button><span>忽略对象键顺序，数组按下标比较；数字写法不同时列为差异。</span></div>
  <p v-if="error" class="analysis-error" role="alert">{{error}}</p>
  <section v-if="result" class="analysis-card analysis-diff" aria-label="对比结果">
   <header><strong>{{result.count?'发现 '+result.count.toLocaleString()+' 处差异':'两份 JSON 没有差异'}}</strong><span v-if="result.count>result.changes.length">只显示前 {{result.changes.length}} 处</span></header>
   <details v-for="change in result.changes" :key="change.path" @toggle="$event.target.open?openDiff.add(change.path):openDiff.delete(change.path)">
    <summary><span :class="'diff-'+change.type">{{{added:'新增',removed:'删除',changed:'变更'}[change.type]}}</span><code>{{change.path||'根节点'}}</code><code>{{previewNode(change.left)}}</code><code>{{previewNode(change.right)}}</code></summary>
    <div v-if="openDiff.has(change.path)" class="analysis-grid"><pre>{{diffDetail(change.left)}}</pre><pre>{{diffDetail(change.right)}}</pre></div>
   </details>
  </section>
  <p class="analysis-foot">所有内容在本机处理 · 单个文件最大 2 MiB · 不修改原始文件</p>
 </section>
</template>
