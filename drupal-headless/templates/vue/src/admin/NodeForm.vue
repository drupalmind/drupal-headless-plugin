<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { deleteNode, getForm, saveNode } from "../lib/api.js";
import { navigate, notify } from "../lib/app.js";
import { buildDocument, mapServerErrors, validate } from "../lib/document.js";
import AppLink from "../components/AppLink.vue";
import EditorField from "./EditorField.vue";

const props = defineProps({ bundle: { type: String, required: true }, id: { type: String, default: undefined } });
const form = ref(null);
const values = ref({});
const loadError = ref(null);
const errors = ref({});
const banner = ref([]);
const saving = ref(false);
const dirty = ref(false);
const confirmDelete = ref(false);

async function load() {
  form.value = null;
  loadError.value = null;
  try {
    const f = await getForm(props.bundle, props.id);
    form.value = f;
    values.value = Object.fromEntries(f.fields.map((x) => [x.name, x.value]));
    errors.value = {};
    banner.value = [];
    dirty.value = false;
  } catch (e) {
    loadError.value = e;
  }
}
load();

const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
watch(dirty, (d) => (d ? window.addEventListener("beforeunload", warn) : window.removeEventListener("beforeunload", warn)));
onUnmounted(() => window.removeEventListener("beforeunload", warn));

const main = computed(() => form.value?.fields.filter((f) => f.region === "main") ?? []);
const meta = computed(() => form.value?.fields.filter((f) => f.region === "meta") ?? []);
const published = computed(() => {
  const status = values.value.status?.[0]?.value;
  return status === undefined ? form.value?.entity?.status : status === true || Number(status) === 1;
});
const heading = computed(() => {
  const label = form.value?.type.label.toLowerCase();
  return (props.id ? form.value?.entity?.title : values.value.title?.[0]?.value) || `Untitled ${label}`;
});

function setField(name, items) {
  values.value = { ...values.value, [name]: items };
  errors.value = { ...errors.value, [name]: undefined };
  banner.value = [];
  dirty.value = true;
}

async function save() {
  const local = validate(form.value, values.value);
  if (Object.keys(local).length) {
    errors.value = local;
    banner.value = ["Fix the highlighted fields, then save again."];
    await nextTick();
    document.querySelector(".has-error")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  saving.value = true;
  banner.value = [];
  try {
    const res = await saveNode(form.value, buildDocument(form.value, values.value, props.id), props.id);
    dirty.value = false;
    const title = res.data.attributes.title;
    if (props.id) {
      notify(`Saved “${title}”`);
      await load();
    } else {
      notify(`${form.value.type.label} “${title}” created`);
      navigate(`/admin/content/${props.bundle}/${res.data.id}`, { replace: true });
    }
  } catch (err) {
    const { fieldErrors, general } = mapServerErrors(form.value, err.errors ?? []);
    errors.value = fieldErrors;
    banner.value = general.length ? general : Object.keys(fieldErrors).length ? ["Drupal didn't accept some fields. See the messages below."] : [err.message];
  } finally {
    saving.value = false;
  }
}

async function remove() {
  try {
    await deleteNode(props.bundle, props.id);
    notify(`Deleted “${form.value.entity.title}”`);
    navigate("/admin/content", { replace: true });
  } catch (err) {
    banner.value = [err.message];
    confirmDelete.value = false;
  }
}
</script>

<template>
  <section v-if="loadError" class="form-page">
    <div class="alert alert-danger">{{ loadError.message }}</div>
    <AppLink to="/admin/content">Back to content</AppLink>
  </section>
  <section v-else-if="!form" class="form-page"><p class="muted">Loading form…</p></section>
  <form v-else class="form-page" novalidate @submit.prevent="save">
    <div class="form-head">
      <AppLink to="/admin/content" class="back" aria-label="Back to content">←</AppLink>
      <div class="form-title">
        <span class="eyebrow">{{ id ? `Edit ${form.type.label.toLowerCase()}` : `New ${form.type.label.toLowerCase()}` }}</span>
        <h1>{{ heading }}</h1>
      </div>
      <span :class="['badge', published ? 'badge-success' : 'badge-warning']">{{ published ? "Published" : "Unpublished" }}</span>
      <span v-if="dirty" class="muted small">Unsaved changes</span>
      <button class="btn btn-primary" :disabled="saving">{{ saving ? "Saving…" : "Save" }}</button>
    </div>

    <div v-if="banner.length" class="alert alert-danger" role="alert"><p v-for="(b, i) in banner" :key="i">{{ b }}</p></div>

    <div :class="['form-grid', { 'no-sidebar': !meta.length }]">
      <div class="form-main card">
        <EditorField v-for="f in main" :key="f.name" :field="f" :form="form" :items="values[f.name] ?? []" :error="errors[f.name]" @update="setField(f.name, $event)" />
      </div>
      <aside v-if="meta.length" class="form-side">
        <div class="card side-card">
          <h2>Publishing</h2>
          <EditorField v-for="f in meta" :key="f.name" :field="f" :form="form" :items="values[f.name] ?? []" :error="errors[f.name]" @update="setField(f.name, $event)" />
          <p v-if="form.entity" class="muted small">Last saved {{ new Date(form.entity.changed).toLocaleString() }}</p>
        </div>
        <div v-if="form.skipped.length" class="card side-card">
          <h2>Not editable here</h2>
          <p class="muted small">{{ form.skipped.map((s) => s.label).join(", ") }}: these fields are disabled in JSON:API.</p>
        </div>
        <div v-if="form.access.delete" class="card side-card danger-zone">
          <template v-if="confirmDelete">
            <p>Delete “{{ form.entity.title }}”? This can't be undone.</p>
            <div class="row-gap">
              <button type="button" class="btn btn-danger btn-sm" @click="remove">Delete</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="confirmDelete = false">Cancel</button>
            </div>
          </template>
          <button v-else type="button" class="btn btn-ghost btn-sm btn-danger-text" @click="confirmDelete = true">Delete this {{ form.type.label.toLowerCase() }}</button>
        </div>
      </aside>
    </div>
  </form>
</template>
