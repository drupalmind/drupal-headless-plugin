---
description: Set up a local headless Drupal (DDEV) with a React, Vue, Angular, Next.js, Nuxt, SvelteKit or Astro frontend, or Drupal only
argument-hint: <folder> [react|vue|angular|next|nuxt|sveltekit|astro|none]
---

Set up a local headless Drupal project for the user with the `drupal-bootstrap` MCP tools, following the headless-drupal skill.

Arguments: `$ARGUMENTS`

1. **Folder.** The first argument is the parent folder (absolute, or relative to the current folder; expand it to an absolute path). If it is missing, ask for it.
2. **Frontend.** The second argument picks the frontend. If it is missing, ask the user which one they want, offering:
   React (Vite), Vue (Vite), Angular, Next.js, Nuxt, SvelteKit, Astro, or Drupal only (no frontend).
3. **Layout.** Drupal goes in `<folder>/backend` with DDEV project name = the folder's name (lowercase, dashes).
   The frontend goes in `<folder>/frontend`.
4. **Run, in order, stopping to report if a step fails:**
   1. `env_status` on `<folder>/backend`
   2. `project_create` (template `recommended-project`, name as above)
   3. `site_install` with profile `minimal`, which also sets up the admin UI (Toolbar, Claro, Field UI, config pages) (on current Drupal 11, e.g. 11.4.14, no install profile adds content types; step 5 adds them)
   4. `headless_preset_apply` with `frontend_origins` = `http://localhost:<port of the chosen frontend>`
      (react/vue/sveltekit 5173, angular 4200, next/nuxt 3000, astro 4321; Drupal only: leave the default)
   5. `sample_content_create` with count 3 (adds the Article and Basic page types, demo articles and an About page)
   6. `config_export`
   7. unless Drupal only: `frontend_scaffold` with the chosen framework and `frontend_dir` = `<folder>/frontend`
   8. for React, Vue or Angular: `editorial_setup`, then `config_export` again. These apps include a content editor at `/admin`;
      this step adds the Drupal side (Field UI, headless_editor module, JSON:API writes, roles and the four test users).
      For other frameworks skip it: they get the public pages only.
5. **If a step needs the user** (DDEV asks for a password to add a hosts entry, or the npm registry refuses with 401),
   explain what to run, wait for them, then call the same tool again: the tools resume.
6. **Finish** with a short summary: Drupal URL, the one-time admin login link, the JSON:API URL (`/jsonapi`),
   the command to start the frontend and its URL, and where each folder is. For React, Vue or Angular, add the editor URL
   (`http://localhost:5173/admin`, or `http://localhost:4200/admin` for Angular), the four test users and their roles, and the path of `test-users.local.json`
   that holds their passwords. Never print the passwords.
