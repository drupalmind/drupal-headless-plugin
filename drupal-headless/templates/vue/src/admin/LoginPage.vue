<script setup>
import { ref } from "vue";
import { signIn } from "../auth.js";
import { SITE_NAME } from "../config.js";
import { navigate } from "../lib/app.js";
import AppLink from "../components/AppLink.vue";

const props = defineProps({ next: { type: String, default: "/admin/content" } });
const name = ref("");
const pass = ref("");
const error = ref(null);
const busy = ref(false);

async function submit() {
  if (!name.value.trim() || !pass.value) return (error.value = "Enter your username and password.");
  busy.value = true;
  error.value = null;
  try {
    await signIn(name.value.trim(), pass.value);
    navigate(props.next, { replace: true });
  } catch (err) {
    error.value = err.status === 400 ? "That username and password don't match. Try again." : err.message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="login-page">
    <form class="login-card" novalidate @submit.prevent="submit">
      <AppLink to="/" class="login-brand">{{ SITE_NAME }}</AppLink>
      <h1>Sign in to manage content</h1>
      <p class="muted">Use your Drupal account. What you can do here follows your Drupal role.</p>
      <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
      <label class="field-label" for="login-name">Username</label>
      <input id="login-name" v-model="name" autocomplete="username" autofocus @input="error = null" />
      <label class="field-label" for="login-pass">Password</label>
      <input id="login-pass" v-model="pass" type="password" autocomplete="current-password" @input="error = null" />
      <button class="btn btn-primary btn-block" :disabled="busy">{{ busy ? "Signing in…" : "Sign in" }}</button>
    </form>
  </div>
</template>
