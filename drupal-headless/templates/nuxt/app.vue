<script setup>
const { data: articles, error } = await useFetch("/api/articles");
</script>

<template>
  <main>
    <h1>Articles from Drupal</h1>
    <p v-if="error" class="error">{{ error.data?.message || error.message }}</p>
    <p v-else-if="articles?.length === 0">No articles yet. Create one in Drupal.</p>
    <article v-for="a in articles" :key="a.id">
      <h2>{{ a.title }}</h2>
      <time :datetime="a.created">{{ a.created.slice(0, 10) }}</time>
      <p>{{ a.excerpt }}</p>
    </article>
  </main>
</template>
