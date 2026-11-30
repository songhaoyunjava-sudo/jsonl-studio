<script setup>
import {ref,computed} from 'vue';
import {childPointer,previewNode} from './json-analysis.js';
const props=defineProps({node:Object,path:{type:String,default:''},name:String,depth:{type:Number,default:0},selected:String});
const emit=defineEmits(['pick']);
const open=ref(props.depth===0),limit=ref(40);
const children=computed(()=>props.node.children?.slice(0,limit.value)??[]);
</script>

<template>
 <div class="analysis-node">
  <div class="analysis-node-line" :class="{picked:selected===path}">
   <button v-if="node.children?.length" class="analysis-twisty" :aria-expanded="open" :aria-label="(open?'折叠 ':'展开 ')+(name??'根节点')" @click="open=!open">{{open?'▾':'▸'}}</button>
   <span v-else class="analysis-twisty"></span>
   <button class="analysis-node-name" :title="path||'根节点'" @click="emit('pick',path)">
    <b>{{name===undefined?'根节点':JSON.stringify(name)}}</b>
    <span :class="'node-type-'+node.kind">{{previewNode(node)}}</span>
   </button>
  </div>
  <div v-if="open&&node.children?.length" class="analysis-children">
   <AnalysisNode v-for="(child,i) in children" :key="i" :node="child.node" :name="child.key" :path="childPointer(path,child.key)" :depth="depth+1" :selected="selected" @pick="emit('pick',$event)"/>
   <button v-if="node.children.length>limit" class="text-action" @click="limit+=40">再显示 {{Math.min(40,node.children.length-limit)}} 项（共 {{node.children.length}}）</button>
  </div>
 </div>
</template>
