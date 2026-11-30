<script setup>
import {ref,shallowRef,onMounted,watch} from 'vue';
const props=defineProps({node:Object,depth:{type:Number,default:0},selected:Number,fetchChildren:{type:Function,required:true}});
const emit=defineEmits(['pick']);
const open=ref(props.depth===0),children=shallowRef([]),loading=ref(false),error=ref('');
async function more(){
 if(loading.value||children.value.length>=props.node.childrenCount)return;
 loading.value=true;error.value='';
 try{children.value=[...children.value,...await props.fetchChildren(props.node.id,children.value.length)];}
 catch(e){if(e.name!=='AbortError')error.value=e.message;}
 finally{loading.value=false;}
}
watch(open,value=>{if(value&&!children.value.length)more();});
onMounted(()=>{if(open.value)more();});
</script>
<template>
 <div class="analysis-node">
  <div class="analysis-node-line" :class="{picked:selected===node.id}">
   <button v-if="node.childrenCount" class="analysis-twisty" :aria-expanded="open" :aria-label="(open?'折叠 ':'展开 ')+(node.label??'根节点')" @click="open=!open">{{open?'▾':'▸'}}</button>
   <span v-else class="analysis-twisty"></span>
   <button class="analysis-node-name" :title="node.label??'根节点'" @click="emit('pick',node.id)">
    <b>{{node.label===null?'根节点':JSON.stringify(node.label)}}</b>
    <span :class="'node-type-'+node.kind">{{node.preview}}</span>
   </button>
  </div>
  <div v-if="open&&node.childrenCount" class="analysis-children">
   <AnalysisNode v-for="child in children" :key="child.id" :node="child" :depth="depth+1" :selected="selected" :fetch-children="fetchChildren" @pick="emit('pick',$event)"/>
   <button v-if="children.length<node.childrenCount" class="text-action" :disabled="loading" @click="more">{{loading?'加载中…':'再显示 '+Math.min(40,node.childrenCount-children.length)+' 项（共 '+node.childrenCount+'）'}}</button>
   <span v-if="error" role="alert">{{error}}</span>
  </div>
 </div>
</template>
