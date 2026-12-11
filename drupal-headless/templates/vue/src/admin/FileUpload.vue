<script setup>
import { ref } from "vue";
import { uploadFile } from "../lib/api.js";
import * as w from "../lib/widgets.js";

const props = defineProps({ id: String, field: Object, form: Object, items: Array });
const emit = defineEmits(["update"]);
const busy = ref(false);
const error = ref(null);
const input = ref(null);
const isImage = props.field.type === "image";

async function upload(fileList) {
  error.value = null;
  busy.value = true;
  try {
    const added = [];
    for (const file of fileList) added.push(await uploadFile(props.form, props.field, file));
    emit("update", props.field.cardinality === 1 ? added.slice(0, 1) : [...props.items, ...added]);
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
    if (input.value) input.value.value = "";
  }
}
const setMeta = (i, patch) => emit("update", w.setItemMeta(props.items, i, patch));
const drop = (e) => e.dataTransfer.files.length && upload([...e.dataTransfer.files]);
</script>

<template>
  <div class="files">
    <div v-for="(item, i) in items" :key="item.id" class="file-item">
      <img v-if="isImage && item.url" :src="item.url" alt="" class="file-thumb" />
      <span v-else class="file-icon" aria-hidden="true">▤</span>
      <div class="file-meta">
        <span class="file-name">{{ item.label }}</span>
        <input v-if="isImage && field.settings.alt_field !== false" type="text" aria-label="Alternative text"
          :placeholder="`Alternative text${field.settings.alt_field_required ? ' (required)' : ''}`" :value="item.meta?.alt ?? ''"
          @input="setMeta(i, { alt: $event.target.value })" />
        <input v-if="isImage && field.settings.title_field" type="text" aria-label="Image title" placeholder="Title" :value="item.meta?.title ?? ''"
          @input="setMeta(i, { title: $event.target.value })" />
        <input v-if="!isImage && field.settings.description_field" type="text" aria-label="File description" placeholder="Description"
          :value="item.meta?.description ?? ''" @input="setMeta(i, { description: $event.target.value })" />
      </div>
      <button type="button" class="btn btn-ghost btn-sm" @click="emit('update', items.filter((_, n) => n !== i))">Remove</button>
    </div>
    <label v-if="w.fileRoom(field, items)" :class="['dropzone', { 'is-busy': busy }]" :for="id" @dragover.prevent @drop.prevent="drop">
      <input :id="id" ref="input" type="file" :accept="w.fileAccept(field) || undefined" :multiple="field.cardinality !== 1" hidden
        @change="upload([...$event.target.files])" />
      <strong>{{ busy ? "Uploading…" : isImage ? "Drop an image or choose a file" : "Drop a file or choose one" }}</strong>
      <span v-if="field.settings.file_extensions">{{ field.settings.file_extensions }}{{ field.settings.max_filesize ? ` · up to ${field.settings.max_filesize}` : "" }}</span>
    </label>
    <p v-if="error" class="field-error">{{ error }}</p>
  </div>
</template>
