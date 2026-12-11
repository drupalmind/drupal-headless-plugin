<script setup>
import { onMounted, ref } from "vue";
import { auth } from "../auth.js";
import { formatDate, getArticle, label } from "../lib/content.js";
import { linkShown } from "../lib/widgets.js";
import AppLink from "../components/AppLink.vue";
import SiteFooter from "./SiteFooter.vue";
import SiteHeader from "./SiteHeader.vue";

const props = defineProps({ id: { type: String, required: true } });
const article = ref(null);
const error = ref(null);
onMounted(() => getArticle(props.id).then((a) => (article.value = a)).catch((e) => (error.value = e.message)));
</script>

<template>
  <div class="site">
    <SiteHeader />
    <main class="wrap article-wrap">
      <AppLink to="/" class="back-link">← All articles</AppLink>
      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <p v-else-if="!article" class="muted">Loading…</p>
      <article v-else class="article">
        <span v-if="article.category" class="tag">{{ label(article.category) }}</span>
        <h1>{{ article.title }}</h1>
        <p v-if="article.subtitle" class="article-subtitle">{{ article.subtitle }}</p>
        <div class="article-meta">
          <time :datetime="article.created">{{ formatDate(article.created) }}</time>
          <AppLink v-if="auth.me?.can?.overview" :to="`/admin/content/article/${article.id}`" class="btn btn-secondary btn-sm">Edit</AppLink>
        </div>
        <img v-if="article.image" class="article-image" :src="article.image.url" :alt="article.image.alt" />
        <!-- Drupal filtered this HTML through the field's text format. -->
        <div class="prose" v-html="article.body" />
        <p v-if="article.link?.uri" class="further">
          Further reading: <a :href="linkShown(article.link.uri)">{{ article.link.title || linkShown(article.link.uri) }}</a>
        </p>
      </article>
    </main>
    <SiteFooter />
  </div>
</template>
