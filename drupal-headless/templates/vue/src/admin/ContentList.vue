<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { auth } from "../auth.js";
import { deleteNode, listContent } from "../lib/api.js";
import { navigate, notify } from "../lib/app.js";
import { contentDate } from "../lib/widgets.js";
import AppLink from "../components/AppLink.vue";

const filters = reactive({ q: "", type: "", status: "", page: 0 });
const search = ref("");
const data = ref(null);
const error = ref(null);
const confirming = ref(null);
const adding = ref(false);
const addMenu = ref(null);
const types = computed(() => auth.me?.types ?? []);
const creatable = computed(() => types.value.filter((t) => t.create));
const pages = computed(() => (data.value ? Math.ceil(data.value.total / data.value.page_size) : 0));
const filtered = computed(() => filters.q || filters.type || filters.status);

const load = () =>
  listContent({ ...filters })
    .then((d) => { data.value = d; error.value = null; })
    .catch((e) => (error.value = e.message));
watch(filters, load, { immediate: true });

let searchTimer;
watch(search, (q) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { if (filters.q !== q) Object.assign(filters, { q, page: 0 }); }, 250);
});

const closeMenu = (e) => { if (!addMenu.value?.contains(e.target)) adding.value = false; };
onMounted(() => document.addEventListener("mousedown", closeMenu));
onUnmounted(() => document.removeEventListener("mousedown", closeMenu));

function add() {
  if (creatable.value.length === 1) navigate(`/admin/content/add/${creatable.value[0].id}`);
  else adding.value = !adding.value;
}

async function remove(row) {
  try {
    await deleteNode(row.type, row.id);
    notify(`Deleted “${row.title}”`);
    confirming.value = null;
    load();
  } catch (e) {
    notify(e.message, "danger");
  }
}
</script>

<template>
  <section class="content-page">
    <div class="page-head">
      <div>
        <h1>Content</h1>
        <p class="muted">{{ data ? `${data.total} item${data.total === 1 ? "" : "s"}` : " " }}</p>
      </div>
      <div v-if="creatable.length" ref="addMenu" class="menu-wrap">
        <button type="button" class="btn btn-primary" :aria-expanded="adding" aria-haspopup="menu" @click="add">+ Add content</button>
        <div v-if="adding" class="menu" role="menu">
          <AppLink v-for="t in creatable" :key="t.id" role="menuitem" :to="`/admin/content/add/${t.id}`" class="menu-item">
            <strong>{{ t.label }}</strong>
            <span v-if="t.description">{{ t.description }}</span>
          </AppLink>
        </div>
      </div>
    </div>

    <div class="filters" role="search">
      <input v-model="search" type="search" placeholder="Search titles" aria-label="Search titles" />
      <select aria-label="Content type" :value="filters.type" @change="Object.assign(filters, { type: $event.target.value, page: 0 })">
        <option value="">All types</option>
        <option v-for="t in types" :key="t.id" :value="t.id">{{ t.label }}</option>
      </select>
      <select aria-label="Status" :value="filters.status" @change="Object.assign(filters, { status: $event.target.value, page: 0 })">
        <option value="">Any status</option>
        <option value="1">Published</option>
        <option value="0">Unpublished</option>
      </select>
    </div>

    <div v-if="error" class="alert alert-danger">{{ error }}</div>

    <div class="table-card">
      <table class="content-table">
        <thead>
          <tr><th>Title</th><th>Type</th><th>Author</th><th>Status</th><th>Updated</th><th><span class="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          <tr v-if="!data && !error"><td colspan="6" class="empty">Loading…</td></tr>
          <tr v-else-if="data && data.rows.length === 0">
            <td colspan="6" class="empty">
              {{ filtered ? "Nothing matches these filters." : creatable.length ? "Create your first piece of content with Add content." : "There's no content you can see yet." }}
            </td>
          </tr>
          <tr v-for="row in data?.rows ?? []" :key="row.id">
            <td class="col-title">
              <AppLink v-if="row.can_update" :to="`/admin/content/${row.type}/${row.id}`">{{ row.title }}</AppLink>
              <span v-else>{{ row.title }}</span>
            </td>
            <td>{{ row.type_label }}</td>
            <td>{{ row.author }}</td>
            <td><span :class="['badge', row.status ? 'badge-success' : 'badge-warning']">{{ row.status ? "Published" : "Unpublished" }}</span></td>
            <td class="muted nowrap">{{ contentDate.format(new Date(row.changed)) }}</td>
            <td class="col-actions">
              <span v-if="confirming === row.id" class="confirm">
                Delete?
                <button type="button" class="btn btn-danger btn-sm" @click="remove(row)">Delete</button>
                <button type="button" class="btn btn-ghost btn-sm" @click="confirming = null">Cancel</button>
              </span>
              <template v-else>
                <AppLink v-if="row.can_update" class="btn btn-secondary btn-sm" :to="`/admin/content/${row.type}/${row.id}`">Edit</AppLink>
                <button v-if="row.can_delete" type="button" class="btn btn-ghost btn-sm btn-danger-text" @click="confirming = row.id">Delete</button>
                <span v-if="!row.can_update && !row.can_delete" class="muted small">View only</span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <nav v-if="pages > 1" class="pager" aria-label="Pages">
      <button type="button" class="btn btn-secondary btn-sm" :disabled="filters.page === 0" @click="filters.page--">Previous</button>
      <span class="muted">Page {{ filters.page + 1 }} of {{ pages }}</span>
      <button type="button" class="btn btn-secondary btn-sm" :disabled="filters.page + 1 >= pages" @click="filters.page++">Next</button>
    </nav>
  </section>
</template>
