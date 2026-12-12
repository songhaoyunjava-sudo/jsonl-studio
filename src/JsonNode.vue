<script setup>
import {computed,ref} from 'vue';
const props=defineProps({node:{type:Object,required:true},label:String,depth:{type:Number,default:0}});
const open=ref(props.depth===0),limit=ref(80);
const entries=computed(()=>props.node.children??[]);
const complex=computed(()=>!!props.node.children);
const array=computed(()=>props.node.kind==='array');
</script>
<template><div class="json-node"><div class="node-line" :style="{paddingLeft:depth*18+'px'}"><button v-if="complex" class="twisty" @click="open=!open" :aria-label="(open?'折叠':'展开')+' '+label">{{open?'▾':'▸'}}</button><span v-else class="twisty"></span><span v-if="label!==undefined" class="json-key">{{label===''?'&quot;&quot;':label}}<span class="punct">: </span></span><template v-if="complex"><span class="punct">{{array?'[':'{'}}</span><span class="node-meta">{{entries.length}} {{array?'items':'keys'}}</span><span v-if="!open" class="punct">{{array?']':'}'}}</span></template><span v-else :class="'json-'+node.kind">{{node.raw}}</span></div><template v-if="complex&&open"><JsonNode v-for="({key,node:child},index) in entries.slice(0,limit)" :key="index" :node="child" :label="key" :depth="depth+1"/><button v-if="entries.length>limit" class="text-action" @click="limit+=80">显示更多字段</button><div class="punct node-close" :style="{paddingLeft:depth*18+23+'px'}">{{array?']':'}'}}</div></template></div></template>
