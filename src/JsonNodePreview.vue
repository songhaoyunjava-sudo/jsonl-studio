<script setup>
import {computed,onBeforeUnmount,onMounted,ref} from 'vue';

const props=defineProps({
 path:{type:String,default:''},
 text:{type:String,required:true},
 truncated:Boolean,
 height:{type:Number,default:160}
});
const emit=defineEmits(['update:height','copy-path','copy-node']);
const pane=ref(),dialog=ref(),expandButton=ref(),areaHeight=ref(0);
const minHeight=computed(()=>Math.min(116,maxHeight.value));
const maxHeight=computed(()=>Math.max(0,areaHeight.value-64));
const visibleHeight=computed(()=>Math.min(maxHeight.value,Math.max(minHeight.value,props.height)));
const dividerValue=computed(()=>Math.round(visibleHeight.value));
let observer,drag=null;

function setHeight(height){
 emit('update:height',Math.round(Math.min(maxHeight.value,Math.max(minHeight.value,height))));
}
function startDrag(event){
 if(event.button!==0||!event.isPrimary)return;
 drag={id:event.pointerId,y:event.clientY,height:visibleHeight.value};
 event.currentTarget.setPointerCapture(event.pointerId);
 event.preventDefault();
}
function moveDrag(event){
 if(drag?.id===event.pointerId)setHeight(drag.height+drag.y-event.clientY);
}
function stopDrag(event){
 if(drag?.id===event.pointerId)drag=null;
}
function resizeWithKeyboard(event){
 const step=event.shiftKey?64:16;
 const sizes={ArrowUp:visibleHeight.value+step,ArrowDown:visibleHeight.value-step,Home:minHeight.value,End:maxHeight.value};
 if(!Object.hasOwn(sizes,event.key))return;
 event.preventDefault();
 setHeight(sizes[event.key]);
}
function expand(){
 if(!dialog.value?.open)dialog.value?.showModal();
}
function restoreFocus(){
 expandButton.value?.focus();
}
onMounted(()=>{
 const area=pane.value.parentElement;
 const fixed=Array.from(area.children).filter(el=>el!==pane.value&&!el.matches('.analysis-tree, dialog'));
 const measure=()=>{
  const chrome=fixed.reduce((height,el)=>height+el.getBoundingClientRect().height,0);
  areaHeight.value=Math.max(0,area.clientHeight-chrome);
 };
 observer=new ResizeObserver(measure);
 observer.observe(area);
 for(const el of fixed)observer.observe(el);
 measure();
});
onBeforeUnmount(()=>observer?.disconnect());
</script>

<template>
 <section ref="pane" class="node-preview" :style="{height:visibleHeight+'px'}" aria-label="选中节点">
  <div class="node-preview-divider" role="separator" tabindex="0" aria-label="调整选中节点预览高度"
   aria-orientation="horizontal" :aria-valuemin="Math.round(minHeight)" :aria-valuemax="Math.round(maxHeight)" :aria-valuenow="dividerValue"
   title="向上拖动放大预览，也可用方向键调整"
   @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="stopDrag"
   @pointercancel="stopDrag" @lostpointercapture="stopDrag" @keydown="resizeWithKeyboard"/>
  <header class="node-preview-header">
   <strong>选中节点</strong><code :title="path||'根'">{{path||'根'}}</code>
   <div class="node-preview-actions">
    <el-button size="small" :disabled="!path" @click="emit('copy-path')">复制路径</el-button>
    <el-button size="small" @click="emit('copy-node')">复制节点</el-button>
    <button ref="expandButton" class="el-button el-button--small node-preview-expand" type="button" @click="expand">放大</button>
   </div>
  </header>
  <p v-if="truncated" class="node-preview-note">仅预览开头；复制有大小限制。</p>
  <textarea readonly :value="text" aria-label="提取节点" spellcheck="false"/>
 </section>

 <dialog ref="dialog" class="expanded-node-preview" aria-label="选中节点预览" @close="restoreFocus">
  <div class="expanded-node-body">
   <header class="node-preview-header">
    <strong>选中节点</strong><code :title="path||'根'">{{path||'根'}}</code>
    <div class="node-preview-actions">
     <el-button size="small" :disabled="!path" @click="emit('copy-path')">复制路径</el-button>
     <el-button size="small" @click="emit('copy-node')">复制节点</el-button>
     <button autofocus class="el-button el-button--small node-preview-expand" type="button" @click="dialog?.close()">还原</button>
    </div>
   </header>
   <p v-if="truncated" class="node-preview-note">仅预览开头；复制有大小限制。</p>
   <textarea readonly :value="text" aria-label="放大的节点内容" spellcheck="false"/>
  </div>
 </dialog>
</template>

<style scoped>
.node-preview {
 flex: none;
 min-height: 0;
 display: flex;
 flex-direction: column;
 overflow: hidden;
 padding: 0 9px 8px;
 border-top: 1px solid var(--line);
 background: var(--surface);
}
.node-preview-divider {
 position: relative;
 flex: 0 0 12px;
 margin: 0 -9px 2px;
 cursor: ns-resize;
 touch-action: none;
 user-select: none;
}
.node-preview-divider::before {
 position: absolute;
 inset: 4px auto auto calc(50% - 18px);
 width: 36px;
 height: 4px;
 border-radius: 4px;
 background: var(--line);
 content: "";
}
.node-preview-divider:hover::before,.node-preview-divider:focus-visible::before { background: var(--accent); }
.node-preview-divider:focus-visible { outline: 1px solid var(--accent); outline-offset: -1px; }
.node-preview-header {
 display: flex;
 align-items: center;
 flex: none;
 flex-wrap: wrap;
 gap: 5px 8px;
 min-width: 0;
 padding: 0 0 6px;
 font-size: 13px;
}
.node-preview-header strong { flex: none; }
.node-preview-header code { flex: 1 1 50px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.node-preview-actions { display: flex; flex-wrap: wrap; gap: 4px; margin-left: auto; }
.node-preview-actions .el-button + .el-button { margin-left: 0; }
.node-preview-expand { color: var(--accent); }
.node-preview-note { flex: none; color: var(--muted); font-size: 12px; margin: 0 0 5px; }
.node-preview textarea,.expanded-node-preview textarea {
 display: block;
 flex: 1 1 0;
 width: 100%;
 min-height: 0;
 overflow: auto;
 padding: 8px;
 resize: none;
 border: 1px solid var(--line);
 border-radius: 6px;
 color: var(--ink);
 background: var(--paper);
 font: 13px/1.55 var(--code);
}
.expanded-node-preview {
 width: min(1000px, calc(100% - 32px));
 height: min(760px, calc(100% - 32px));
 max-width: none;
 max-height: none;
 gap: 8px;
 padding: 14px;
 border: 1px solid var(--line);
 border-radius: 10px;
 background: var(--surface);
 color: var(--ink);
}
.expanded-node-preview::backdrop { background: rgb(15 30 28 / 42%); }
.expanded-node-body { display: flex; flex-direction: column; height: 100%; }
</style>
