<script setup>
import { ref } from "vue";
import { RICH_TOOLS, applyRichTool, richTextFocus } from "../lib/widgets.js";

// A small rich text editor that writes HTML for Drupal's Basic or Full HTML formats.
const props = defineProps({ id: String, label: String, value: String });
const emit = defineEmits(["update"]);
const source = ref(false);
let editor = null;

// Set the HTML once per mount (also after leaving HTML view), so typing never moves the cursor.
function bindEditor(el) {
  editor = el;
  if (el && el.dataset.ready !== "1") {
    el.innerHTML = props.value || "";
    el.dataset.ready = "1";
  }
}
const emitHtml = () => emit("update", editor?.innerHTML ?? "");
const run = (tool) => applyRichTool(tool, editor) && emitHtml();
</script>

<template>
  <div :class="['rte', { 'rte-source': source }]">
    <div class="rte-toolbar" role="toolbar" :aria-label="`${label} formatting`">
      <template v-for="(tool, i) in RICH_TOOLS" :key="i">
        <span v-if="tool.sep" class="rte-sep" />
        <button v-else type="button" :class="['rte-btn', tool.className]" :title="tool.label" :aria-label="tool.label" :disabled="source"
          @mousedown.prevent @click="run(tool)">{{ tool.icon }}</button>
      </template>
      <button type="button" :class="['rte-btn', 'rte-html', { 'is-on': source }]" :aria-pressed="source" @click="source = !source">HTML</button>
    </div>
    <textarea v-if="source" :id="id" class="rte-code" rows="12" :value="value" @input="emit('update', $event.target.value)" />
    <div v-else :id="id" :ref="bindEditor" class="rte-area prose" role="textbox" aria-multiline="true" :aria-label="label" contenteditable="true"
      @focus="richTextFocus" @input="emitHtml" @blur="emitHtml" />
  </div>
</template>
