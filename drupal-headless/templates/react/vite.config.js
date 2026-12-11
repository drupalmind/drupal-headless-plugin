import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Drupal's paths are forwarded, so the browser talks to one origin: no CORS, and
// Drupal's session cookie works for signing in. cookieDomainRewrite drops the
// cookie's Drupal domain so the browser keeps it for this dev server.
const DRUPAL_PATHS = ["/jsonapi", "/router", "/sites", "/api/editor", "/user/login", "/user/logout"];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const drupal = { target: env.DRUPAL_URL, changeOrigin: true, secure: false, cookieDomainRewrite: { "*": "" } };
  return {
    plugins: [react()],
    define: {
      __DRUPAL_URL__: JSON.stringify(env.DRUPAL_URL ?? ""),
      __SITE_NAME__: JSON.stringify(env.SITE_NAME || "Headless Drupal"),
    },
    server: { port: 5173, proxy: Object.fromEntries(DRUPAL_PATHS.map((p) => [p, drupal])) },
  };
});
