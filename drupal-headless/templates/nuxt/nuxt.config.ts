// NUXT_DRUPAL_URL in .env sets runtimeConfig.drupalUrl (server-only).
export default defineNuxtConfig({
  compatibilityDate: "2025-01-01",
  runtimeConfig: { drupalUrl: "" },
  css: ["~/assets/style.css"],
});
