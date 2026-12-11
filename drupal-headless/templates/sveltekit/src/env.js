import { defineEnvVars } from "@sveltejs/kit/env";

// Server-only variables, read from .env in dev; import them from $app/env/private.
export const variables = defineEnvVars({
  DRUPAL_URL: { description: "Base URL of the Drupal site, e.g. http://my-site.ddev.site:8080" },
});
