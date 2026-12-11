---
name: headless-drupal
description: Set up or extend a local headless (decoupled) Drupal on DDEV with the drupal-bootstrap MCP tools, with a React, Vue, Angular, Next.js, Nuxt, SvelteKit or Astro frontend, or Drupal only. Use when the user wants a local headless/decoupled Drupal setup, a Drupal backend for a JS frontend, to expose content over JSON:API, or to connect a frontend framework to Drupal.
---

# Headless Drupal

Use the `drupal-bootstrap` MCP tools. Never run drush or composer through Bash for these steps:
the tools validate arguments and keep the project config-exportable.

## New project, in order

The `/drupal-headless <folder> [frontend]` command runs this whole flow. Without the command:

1. `env_status` to check DDEV, Docker and whether the folder already holds a project.
2. `project_create` into `<folder>/backend` (template `recommended-project` unless the user wants Drupal CMS). Keep the default `drupal_version` 11.4: on 11.5.0 the JSON:API Extras install breaks. Use `latest` only if the user insists, and tell them why it may fail.
3. `site_install` with profile `minimal`. It also adds the admin UI that `minimal` leaves out: Toolbar, Field UI, the config pages, and Claro as admin theme. On current Drupal 11 (checked on 11.4.14) the `standard` profile adds no content types, only themes and extra modules.
4. `headless_preset_apply` with `frontend_origins` set to the frontend dev URL and `with_next: true` only if they want Next.js preview/revalidation.
5. `sample_content_create` adds the Article and Basic page types (core recipes) and demo content so the frontend has something to show.
6. `config_export`, then tell the user to commit.
7. `frontend_scaffold` with the framework the user picked, into `<folder>/frontend`.
8. React, Vue or Angular: `editorial_setup`, then `config_export`. See "Editing content from the frontend" below.

## Editing content from the frontend

The React, Vue and Angular starters are a public site plus a content editor at `/admin`, like Drupal's Content page.
Drupal keeps content types, fields, form layout, roles and users; the frontend handles creating and editing content.
All three use the same framework-free modules in `src/lib` (copied from `templates/_shared/editor`): fix logic
there once rather than in each framework's components.

- `editorial_setup` installs Field UI (fields and form layout are managed in Drupal) and the `headless_editor`
  module, turns JSON:API writes on, and creates
  the roles `content_admin` (all content, author and date fields) and `content_editor` (creates content,
  edits and deletes their own, can publish), plus the users `admin`, `content-admin`, `content-editor`, `test-user`.
  Passwords go to `<backend>/test-users.local.json` (git-ignored). Never print them; point the user to the file.
- The form comes from Drupal: `GET /api/editor/form/node/<type>` returns the type's form display, in order,
  limited to fields the signed-in user may edit, with widget, settings, options and current values.
  A field added in Drupal's UI appears in the form with no frontend change. Supported widgets: text, textarea,
  formatted text (rich text editor), boolean, number, email, telephone, link, list and reference options,
  reference autocomplete, image, file, timestamp, date, and URL alias. Others show a note and keep their value.
- Saving goes through JSON:API with Drupal's session cookie and CSRF token, so Drupal checks entity and field
  access on every write. Don't add permission checks only in the frontend.
- After adding a content type, run `editorial_setup` again so `content_editor` gets permissions for it.
- If a reference field targets a resource that `jsonapi_lockdown` disabled (for example taxonomy terms),
  the form marks it and saving it fails. Enable that resource in JSON:API Extras first.

## Frontends

| framework | port | reaches Drupal through |
|---|---|---|
| react | 5173 | Vite dev proxy (`/jsonapi`, `/router`, `/sites`, plus `/api/editor` and `/user/login`, `/user/logout` for the editor) |
| vue | 5173 | Vite dev proxy (same paths as React) |
| angular | 4200 | Angular dev-server proxy (`proxy.conf.json`, same paths as React; Drupal URL in `src/config.ts`) |
| next, nuxt | 3000 | server-side fetch (`DRUPAL_URL` / `NUXT_DRUPAL_URL` in `.env`) |
| sveltekit | 5173 | server load function (`DRUPAL_URL` in `.env`) |
| astro | 4321 | server-side fetch in the page (`DRUPAL_URL` in `.env`) |

Every starter lists articles from `/jsonapi/node/article`; React, Vue and Angular also have article pages and the content editor. Frontends use DDEV's `http://` URL, so no local certificate setup is needed.
If the user asks for something not in the list, scaffold the closest one and adapt it, rather than inventing a new setup.

## Rules

- `config_import` and `drush_run` commands that change the database need `confirm: true`.
  Call them once without it, show the user the dry-run output, and only confirm after they agree.
- Only add modules from drupal.org (`drupal/<name>`). Explain why a module is needed before requiring it.
- After any structural change (modules, content types, fields, permissions), run `config_export`.
- After enabling modules, run `jsonapi_lockdown` so their config entities do not appear in JSON:API.
- JSON:API is read-only after the preset. `editorial_setup` turns writes on, which is what the content editor needs; writes still require a signed-in user whose role allows them. Without the editor, leave it read-only unless the user asks.
- Do not print admin passwords. Use the one-time login link the tools return.

## Endpoints after the preset

- `GET /jsonapi` — resource index (aliases and hidden fields are managed by JSON:API Extras at `/admin/config/services/jsonapi`)
- `GET /router/translate-path?path=/about` — resolve a frontend path to an entity (Decoupled Router)
- `POST /oauth/token` — OAuth2 token endpoint (create consumers at `/admin/config/services/consumer`)
