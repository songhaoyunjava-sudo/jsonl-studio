<script setup>
defineProps({ name: { type: String, required: true } });
</script>

<template>
 <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path v-if="name==='braces'" d="M9 4H8a2 2 0 0 0-2 2v3a3 3 0 0 1-3 3 3 3 0 0 1 3 3v3a2 2 0 0 0 2 2h1m6-16h1a2 2 0 0 1 2 2v3a3 3 0 0 0 3 3 3 3 0 0 0-3 3v3a2 2 0 0 1-2 2h-1"/>
  <g v-else-if="name==='records'"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h1m3 0h4m-8 6h1m3 0h4"/></g>
  <g v-else-if="name==='file'"><path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M13 3v6h6M9 13h6m-6 4h6"/></g>
  <g v-else-if="name==='output'"><rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="m8 10 2 2-2 2m5 0h3"/></g>
  <g v-else-if="name==='folder'"><path d="M3.5 8a2 2 0 0 1 2-2H10l2 2h6.5a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M12 10.5v5m-2.5-2.5h5"/></g>
  <path v-else-if="name==='run'" d="m9 5 10 7-10 7z"/>
  <g v-else-if="name==='compare'"><path d="M4 7h16M4 17h16M7 4 4 7l3 3m10 4 3 3-3 3"/></g>
 </svg>
</template>
