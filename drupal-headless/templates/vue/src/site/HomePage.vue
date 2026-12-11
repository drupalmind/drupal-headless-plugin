<script setup>
import { computed, onMounted, ref } from "vue";
import { formatDate, label, listArticles } from "../lib/content.js";
import AppLink from "../components/AppLink.vue";
import SiteFooter from "./SiteFooter.vue";
import SiteHeader from "./SiteHeader.vue";

const articles = ref(null);
const error = ref(null);
onMounted(() => listArticles().then((a) => (articles.value = a)).catch((e) => (error.value = e.message)));
const lead = computed(() => articles.value?.[0]);
const rest = computed(() => articles.value?.slice(1) ?? []);
</script>

<template>
  <div class="site">
    <SiteHeader />
    <main class="wrap">
      <section class="hero">
        <p class="eyebrow">Latest</p>
        <h1>Stories from the newsroom</h1>
        <p class="hero-lede">Written and edited in this app, stored and managed in Drupal.</p>
      </section>
      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-else-if="!articles" class="grid"><div v-for="i in 3" :key="i" class="card-skeleton" /></div>
      <p v-else-if="articles.length === 0" class="muted">No articles yet. Sign in and create the first one.</p>
      <AppLink v-if="lead" :to="`/articles/${lead.id}`" class="lead-card">
        <img v-if="lead.image" :src="lead.image.url" :alt="lead.image.alt" />
        <div class="lead-body">
          <span v-if="lead.category" class="tag">{{ label(lead.category) }}</span>
          <h2>{{ lead.title }}</h2>
          <p v-if="lead.subtitle" class="subtitle">{{ lead.subtitle }}</p>
          <p>{{ lead.excerpt }}</p>
          <time :datetime="lead.created">{{ formatDate(lead.created) }}</time>
        </div>
      </AppLink>
      <div v-if="rest.length" class="grid">
        <AppLink v-for="a in rest" :key="a.id" :to="`/articles/${a.id}`" class="story-card">
          <img v-if="a.image" :src="a.image.url" :alt="a.image.alt" />
          <div v-else class="story-placeholder" aria-hidden="true">{{ a.title.charAt(0) }}</div>
          <div class="story-body">
            <span v-if="a.category" class="tag">{{ label(a.category) }}</span>
            <h3>{{ a.title }}</h3>
            <p>{{ a.subtitle || a.excerpt }}</p>
            <time :datetime="a.created">{{ formatDate(a.created) }}</time>
          </div>
        </AppLink>
      </div>
    </main>
    <SiteFooter />
  </div>
</template>
