<script setup>
import { computed } from "vue";
import * as w from "../lib/widgets.js";

const props = defineProps({ id: String, field: Object, items: Array });
const emit = defineEmits(["update"]);
const multiple = computed(() => props.field.cardinality !== 1);
const selected = computed(() => w.selectedKeys(props.field, props.items));
</script>

<template>
  <select v-if="field.widget === 'options_select'" :id="id" :multiple="multiple"
    @change="emit('update', w.itemsFromKeys(field, [...$event.target.selectedOptions].map((o) => o.value)))">
    <option v-if="!multiple" value="" :selected="selected.size === 0">{{ field.required ? "Choose…" : "None" }}</option>
    <option v-for="o in field.options" :key="w.optionKey(field, o)" :value="w.optionKey(field, o)" :selected="selected.has(w.optionKey(field, o))">{{ o.label }}</option>
  </select>
  <div v-else class="choices" :role="multiple ? 'group' : 'radiogroup'" :aria-labelledby="`${id}-label`">
    <label v-if="!multiple && !field.required" class="choice">
      <input type="radio" :name="id" :checked="selected.size === 0" @change="emit('update', [])" /> None
    </label>
    <label v-for="o in field.options" :key="w.optionKey(field, o)" class="choice">
      <input :type="multiple ? 'checkbox' : 'radio'" :name="id" :checked="selected.has(w.optionKey(field, o))"
        @change="emit('update', w.chooseOption(field, items, o, $event.target.checked))" />
      {{ o.label }}
    </label>
  </div>
</template>
