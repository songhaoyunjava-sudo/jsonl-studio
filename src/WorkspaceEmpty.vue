<script setup>
import WorkspaceGlyph from './WorkspaceGlyph.vue';
defineProps({icon: String, title: String, hint: String});
</script>
<template>
 <div class="workspace-empty">
  <div class="empty-mark" aria-hidden="true"><WorkspaceGlyph :name="icon"/></div>
  <strong>{{title}}</strong>
  <p v-if="hint">{{hint}}</p>
  <slot/>
 </div>
</template>
