<script setup>
import {computed,ref} from 'vue';
const props=defineProps({value:null,label:String,depth:{type:Number,default:0}});
const open=ref(props.depth===0),limit=ref(80);
const complex=computed(()=>props.value!==null&&typeof props.value==='object');
const entries=computed(()=>complex.value?Object.entries(props.value):[]);
const kind=computed(()=>props.value===null?'null':typeof props.value);
</script>
<template><div class="json-node"><div class="node-line" :style="{paddingLeft:depth*18+'px'}"><button v-if="complex" class="twisty" @click="open=!open" :aria-label="(open?'折叠':'展开')+' '+label">{{open?'▾':'▸'}}</button><span v-else class="twisty"></span><span v-if="label" class="json-key">{{label}}<span class="punct">: </span></span><template v-if="complex"><span class="punct">{{Array.isArray(value)?'[':'{'}}</span><span class="node-meta">{{entries.length}} {{Array.isArray(value)?'items':'keys'}}</span><span v-if="!open" class="punct">{{Array.isArray(value)?']':'}'}}</span></template><span v-else :class="'json-'+kind">{{JSON.stringify(value)}}</span></div><template v-if="complex&&open"><JsonNode v-for="[key,item] in entries.slice(0,limit)" :key="key" :value="item" :label="key" :depth="depth+1"/><button v-if="entries.length>limit" class="text-action" @click="limit+=80">显示更多字段</button><div class="punct node-close" :style="{paddingLeft:depth*18+23+'px'}">{{Array.isArray(value)?']':'}'}}</div></template></div></template>
