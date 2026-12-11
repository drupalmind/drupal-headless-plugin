<script setup>
import { auth } from "../auth.js";
import { SITE_NAME } from "../config.js";
import AppLink from "../components/AppLink.vue";
</script>

<template>
  <header class="site-header">
    <div class="wrap site-header-inner">
      <AppLink to="/" class="site-brand">{{ SITE_NAME }}</AppLink>
      <nav class="site-nav">
        <AppLink to="/">Articles</AppLink>
        <AppLink v-if="auth.me?.authenticated" to="/admin/content" class="btn btn-secondary btn-sm">Manage content</AppLink>
        <AppLink v-else to="/admin/login" class="btn btn-secondary btn-sm">Sign in</AppLink>
      </nav>
    </div>
  </header>
</template>
