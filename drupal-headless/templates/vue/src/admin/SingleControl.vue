<script setup>
import * as w from "../lib/widgets.js";
import FormattedText from "./FormattedText.vue";

// Controls that edit one item; EditorField repeats them for multi-value fields.
const props = defineProps({ id: String, kind: String, field: Object, form: Object, item: Object });
const emit = defineEmits(["update"]);
const set = (patch) => emit("update", { ...props.item, ...patch });
function fixAlias(e) {
  const v = e.target.value.trim();
  if (v && !v.startsWith("/")) set({ alias: `/${v}` });
}
</script>

<template>
  <input v-if="['text', 'email', 'tel', 'url'].includes(kind)" :id="id" :type="kind" :value="item.value ?? ''"
    :maxlength="field.settings.max_length || undefined" :placeholder="field.widget_settings.placeholder || undefined"
    @input="set({ value: $event.target.value })" />
  <textarea v-else-if="kind === 'textarea'" :id="id" :rows="field.widget_settings.rows || 4" :value="item.value ?? ''"
    :placeholder="field.widget_settings.placeholder || undefined" @input="set({ value: $event.target.value })" />
  <FormattedText v-else-if="kind === 'formatted'" :id="id" :field="field" :form="form" :item="item" @update="emit('update', $event)" />
  <label v-else-if="kind === 'toggle'" class="toggle" :for="id">
    <input :id="id" type="checkbox" role="switch" :checked="w.isOn(item)" @change="set({ value: $event.target.checked })" />
    <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb" /></span>
    <span class="toggle-label">{{ field.label }}</span>
  </label>
  <div v-else-if="kind === 'number'" class="affix">
    <span v-if="field.settings.prefix">{{ field.settings.prefix }}</span>
    <input :id="id" type="number" :step="w.numberStep(field)" :min="field.settings.min ?? undefined" :max="field.settings.max ?? undefined"
      :value="item.value ?? ''" @input="set({ value: $event.target.value === '' ? null : Number($event.target.value) })" />
    <span v-if="field.settings.suffix">{{ field.settings.suffix }}</span>
  </div>
  <div v-else-if="kind === 'link'" class="link-input">
    <input :id="id" type="text" inputmode="url" placeholder="https://example.com or /about" :value="w.linkShown(item.uri)"
      @input="set({ uri: w.linkStored($event.target.value) })" />
    <input v-if="w.linkTitleMode(field) !== 0" type="text" :aria-label="`${field.label} link text`"
      :placeholder="w.linkTitleMode(field) === 2 ? 'Link text (required)' : 'Link text'" :value="item.title ?? ''" @input="set({ title: $event.target.value })" />
  </div>
  <input v-else-if="kind === 'timestamp'" :id="id" type="datetime-local" :value="w.toLocalInput(item.value)"
    @input="set({ value: w.fromLocalInput($event.target.value) })" />
  <input v-else-if="kind === 'date' && field.settings.datetime_type === 'date'" :id="id" type="date" :value="item.value ?? ''"
    @input="set({ value: $event.target.value || null })" />
  <input v-else-if="kind === 'date'" :id="id" type="datetime-local" :value="w.utcToLocalInput(item.value)"
    @input="set({ value: w.localInputToUtc($event.target.value) })" />
  <input v-else-if="kind === 'path'" :id="id" type="text" placeholder="/about-us" :value="item.alias ?? ''"
    @input="emit('update', w.pathItem(field, item, $event.target.value.trim()))" @blur="fixAlias" />
</template>
