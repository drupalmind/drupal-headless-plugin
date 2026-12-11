<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { onToasts } from "../lib/app.js";

const toasts = ref([]);
let off;
onMounted(() => (off = onToasts((list) => (toasts.value = list))));
onUnmounted(() => off?.());
</script>

<template>
  <div class="toaster" role="status" aria-live="polite">
    <div v-for="t in toasts" :key="t.id" :class="['toast', `toast-${t.tone}`]">{{ t.message }}</div>
  </div>
</template>
