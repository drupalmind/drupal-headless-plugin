<script setup>
import AppLink from "../components/AppLink.vue";
import SiteHeader from "./SiteHeader.vue";
</script>

<template>
  <div class="site">
    <SiteHeader />
    <main class="wrap">
      <section class="hero"><h1>Page not found</h1><p><AppLink to="/">Go to the homepage</AppLink></p></section>
    </main>
  </div>
</template>
