<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { auth } from "./auth.js";
import { adminRoute, currentPath, match, onNavigate } from "./lib/app.js";
import AppLink from "./components/AppLink.vue";
import AppToaster from "./components/AppToaster.vue";
import AdminShell from "./admin/AdminShell.vue";
import ContentList from "./admin/ContentList.vue";
import LoginPage from "./admin/LoginPage.vue";
import NodeForm from "./admin/NodeForm.vue";
import HomePage from "./site/HomePage.vue";
import ArticlePage from "./site/ArticlePage.vue";
import NotFound from "./site/NotFound.vue";

const path = ref(currentPath());
let off;
onMounted(() => (off = onNavigate((p) => (path.value = p))));
onUnmounted(() => off?.());

const isAdmin = computed(() => path.value === "/admin" || path.value.startsWith("/admin/"));
const route = computed(() => adminRoute(path.value));
const article = computed(() => match("/articles/:id", path.value));
</script>

<template>
  <template v-if="isAdmin">
    <div v-if="auth.me === undefined" class="center-page muted">Loading…</div>
    <LoginPage v-else-if="route.name === 'login' || !auth.me.authenticated" :next="route.name === 'login' ? '/admin/content' : path" />
    <AdminShell v-else>
      <section v-if="!auth.me.can.overview" class="empty-state">
        <h1>Your account can't manage content</h1>
        <p class="muted">
          You're signed in as {{ auth.me.name }}, but your Drupal role doesn't include content permissions.
          Ask an administrator to give you the Content editor role.
        </p>
        <AppLink to="/" class="btn btn-secondary">View site</AppLink>
      </section>
      <ContentList v-else-if="route.name === 'content'" />
      <NodeForm v-else-if="route.name === 'form'" :key="route.id ?? `add-${route.bundle}`" :bundle="route.bundle" :id="route.id" />
      <NotFound v-else />
    </AdminShell>
  </template>
  <HomePage v-else-if="path === '/'" />
  <ArticlePage v-else-if="article" :id="article.id" :key="article.id" />
  <NotFound v-else />
  <AppToaster />
</template>
