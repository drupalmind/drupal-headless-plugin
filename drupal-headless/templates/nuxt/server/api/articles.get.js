import { getArticles } from "../utils/drupal.js";

export default defineEventHandler(() => getArticles(useRuntimeConfig().drupalUrl));
