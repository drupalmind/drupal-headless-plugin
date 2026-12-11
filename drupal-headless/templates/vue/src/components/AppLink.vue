<script setup>
import { followLink } from "../lib/app.js";
defineProps({ to: { type: String, required: true } });
</script>

<template>
  <a :href="to" @click="followLink($event, to)"><slot /></a>
</template>
