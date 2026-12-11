<script setup>
import { computed } from "vue";
import * as w from "../lib/widgets.js";
import FileUpload from "./FileUpload.vue";
import OptionsControl from "./OptionsControl.vue";
import ReferencePicker from "./ReferencePicker.vue";
import SingleControl from "./SingleControl.vue";

// One Drupal field: label, the control for its widget kind (lib/widgets.js), help and errors.
const props = defineProps({ field: Object, form: Object, items: Array, error: String });
const emit = defineEmits(["update"]);
const id = computed(() => `field-${props.field.name}`);
const kind = computed(() => w.widgetKind(props.field));
const rows = computed(() => (props.items.length ? props.items : [{}]));
const setRow = (i, item) => emit("update", rows.value.map((x, n) => (n === i ? item : x)));
</script>

<template>
  <div :class="['field', `field-${field.type}`, { 'has-error': error }]">
    <label v-if="kind !== 'toggle'" :id="`${id}-label`" class="field-label" :for="id">
      {{ field.label }}<span v-if="field.required" class="req" title="Required"> *</span>
    </label>
    <p v-if="!kind" class="field-note">
      This field uses Drupal's <code>{{ field.widget }}</code> widget, which this app can't edit yet. Its value is kept; change it in Drupal.
    </p>
    <OptionsControl v-else-if="kind === 'options'" :id="id" :field="field" :items="items" @update="emit('update', $event)" />
    <ReferencePicker v-else-if="kind === 'reference'" :id="id" :field="field" :items="items" @update="emit('update', $event)" />
    <FileUpload v-else-if="kind === 'files'" :id="id" :field="field" :form="form" :items="items" @update="emit('update', $event)" />
    <SingleControl v-else-if="field.cardinality === 1" :id="id" :kind="kind" :field="field" :form="form" :item="items[0] ?? {}" @update="emit('update', [$event])" />
    <div v-else class="multi">
      <div v-for="(item, i) in rows" :key="i" class="multi-row">
        <SingleControl :id="i === 0 ? id : `${id}-${i}`" :kind="kind" :field="field" :form="form" :item="item" @update="setRow(i, $event)" />
        <button v-if="rows.length > 1" type="button" class="btn btn-ghost btn-sm" :aria-label="`Remove item ${i + 1}`" @click="emit('update', rows.filter((_, n) => n !== i))">Remove</button>
      </div>
      <button v-if="rows.length < w.maxItems(field)" type="button" class="link-btn" @click="emit('update', [...rows, {}])">Add another item</button>
    </div>
    <p v-if="field.problem" class="field-note">{{ field.problem }}</p>
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-if="field.description" class="field-help">{{ field.description }}</p>
  </div>
</template>
