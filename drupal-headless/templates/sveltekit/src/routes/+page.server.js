import { DRUPAL_URL } from "$app/env/private";
import { getArticles } from "../lib/drupal.js";

// Runs on the server; DRUPAL_URL comes from .env (declared in src/env.js).
export async function load() {
  try {
    return { articles: await getArticles(DRUPAL_URL), error: null };
  } catch (e) {
    return { articles: [], error: e.message };
  }
}
