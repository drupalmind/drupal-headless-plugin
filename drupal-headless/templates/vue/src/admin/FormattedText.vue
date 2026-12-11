<script setup>
import { computed, ref } from "vue";
import * as w from "../lib/widgets.js";
import RichText from "./RichText.vue";

const props = defineProps({ id: String, field: Object, form: Object, item: Object });
const emit = defineEmits(["update"]);
const allowed = computed(() => w.allowedFormats(props.field, props.form));
const format = computed(() => w.currentFormat(props.field, props.form, props.item));
const showSummary = ref(Boolean(props.item.summary) || Boolean(props.field.widget_settings.show_summary));
const set = (patch) => emit("update", { ...props.item, format: format.value, ...patch });
</script>

<template>
  <input v-if="field.widget === 'text_textfield'" :id="id" type="text" :value="item.value ?? ''" @input="set({ value: $event.target.value })" />
  <div v-else class="formatted">
    <template v-if="field.widget === 'text_textarea_with_summary'">
      <div v-if="showSummary" class="summary">
        <label class="sub-label" :for="`${id}-summary`">Summary</label>
        <textarea :id="`${id}-summary`" :rows="field.widget_settings.summary_rows || 2" :value="item.summary ?? ''"
          placeholder="Shown in listings. Leave empty to use the start of the text." @input="set({ summary: $event.target.value })" />
      </div>
      <button v-else type="button" class="link-btn" @click="showSummary = true">Add a summary</button>
    </template>
    <RichText v-if="w.isRichFormat(format)" :id="id" :label="field.label" :value="item.value ?? ''" @update="set({ value: $event })" />
    <textarea v-else :id="id" :rows="field.widget_settings.rows || 8" :value="item.value ?? ''" @input="set({ value: $event.target.value })" />
    <div v-if="allowed.length > 1" class="format-row">
      <label :for="`${id}-format`">Text format</label>
      <select :id="`${id}-format`" :value="format" @change="set({ format: $event.target.value })">
        <option v-for="f in allowed" :key="f.id" :value="f.id">{{ f.label }}</option>
      </select>
    </div>
  </div>
</template>
