<script setup>
import { auth, signOut } from "../auth.js";
import { DRUPAL_URL, SITE_NAME } from "../config.js";
import { roleLabel } from "../lib/app.js";
import AppLink from "../components/AppLink.vue";
</script>

<template>
  <div class="admin">
    <header class="admin-bar">
      <AppLink to="/admin/content" class="admin-brand">{{ SITE_NAME }}</AppLink>
      <nav class="admin-nav" aria-label="Admin">
        <AppLink to="/admin/content" class="is-active">Content</AppLink>
        <AppLink to="/">View site</AppLink>
        <a v-if="auth.me?.can?.drupal_admin && DRUPAL_URL" :href="`${DRUPAL_URL}/admin`" target="_blank" rel="noreferrer"
          title="Users, roles and content types are managed in Drupal">Drupal admin ↗</a>
      </nav>
      <div class="admin-user">
        <span class="admin-user-name">{{ auth.me?.name }}</span>
        <span class="badge badge-role">{{ roleLabel(auth.me) }}</span>
        <button type="button" class="btn btn-ghost btn-sm" @click="signOut">Sign out</button>
      </div>
    </header>
    <main class="admin-main"><slot /></main>
  </div>
</template>
