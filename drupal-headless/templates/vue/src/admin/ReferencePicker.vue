<script setup>
import { ref, watch } from "vue";
import { searchReferences } from "../lib/api.js";
import * as w from "../lib/widgets.js";

const props = defineProps({ id: String, field: Object, items: Array });
const emit = defineEmits(["update"]);
const q = ref("");
const results = ref([]);
const open = ref(false);

let timer;
watch([q, open], () => {
  clearTimeout(timer);
  if (!open.value) return;
  timer = setTimeout(() => searchReferences(props.field.autocomplete, q.value).then((r) => (results.value = r)).catch(() => (results.value = [])), 200);
});
function pick(r) {
  emit("update", w.addReference(props.field, props.items, r));
  q.value = "";
  open.value = false;
}
const close = () => setTimeout(() => (open.value = false), 150);
</script>

<template>
  <div class="picker">
    <ul v-if="items.length" class="chips">
      <li v-for="i in items" :key="i.id" class="chip">
        {{ i.label }}
        <button type="button" :aria-label="`Remove ${i.label}`" @click="emit('update', items.filter((x) => x.id !== i.id))">×</button>
      </li>
    </ul>
    <div v-if="!w.referenceFull(field, items)" class="picker-search">
      <input :id="id" v-model="q" type="search" autocomplete="off" :placeholder="field.cardinality !== 1 || items.length === 0 ? 'Search…' : 'Search to replace…'"
        @focus="open = true" @blur="close" />
      <ul v-if="open && results.length" class="picker-results" role="listbox">
        <li v-for="r in results" :key="r.id">
          <button type="button" role="option" aria-selected="false" @mousedown.prevent @click="pick(r)">{{ r.label }}</button>
        </li>
      </ul>
    </div>
  </div>
</template>
