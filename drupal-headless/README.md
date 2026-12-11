# drupal-headless (Claude Code plugin)

One plugin for a local headless Drupal: Drupal on DDEV as the backend, plus a frontend of your choice, or Drupal only.

```
/drupal-headless ~/Sites/my-site react
```

or just ask: *"Set up a local headless Drupal with a Vue frontend in ~/Sites/my-site."*

Install it in Claude Code (2.1.275 or later):

```
/plugin install drupal-headless --marketplace drupalmind/drupal-headless-plugin
```

Other ways to install are in the [repository README](../README.md#install).

| Frontend | Option | Dev URL | Reaches Drupal through |
|---|---|---|---|
| React (Vite) | `react` | http://localhost:5173 | Vite dev proxy |
| Vue (Vite) | `vue` | http://localhost:5173 | Vite dev proxy |
| Angular (standalone) | `angular` | http://localhost:4200 | Angular dev-server proxy |
| Next.js (App Router) | `next` | http://localhost:3000 | server-side fetch |
| Nuxt | `nuxt` | http://localhost:3000 | server API route |
| SvelteKit | `sveltekit` | http://localhost:5173 | server load function |
| Astro | `astro` | http://localhost:4321 | server-side fetch |
| Drupal only | `none` | — | — |

Result:

```
my-site/
├── backend/    Drupal 11 on DDEV: JSON:API (read-only, locked down), OAuth, CORS, config in config/sync,
│               admin UI with Toolbar, Claro, Field UI and config import/export
└── frontend/   the chosen app, listing Drupal articles over JSON:API
```

Every starter is a small app shipped in `templates/`, so setup doesn't depend on third-party starter repos; only `npm install` needs the network.

```
drupal-headless/
├── .claude-plugin/plugin.json
├── .mcp.json                      # registers the drupal-bootstrap MCP server
├── mcp/drupal-bootstrap/          # TypeScript MCP server (stdio), bundled to dist/index.js
├── recipes/headless_api/          # Drupal recipe: JSON:API, OAuth, decoupled router, pathauto
├── templates/                     # starter apps: react, vue, angular, next, nuxt, sveltekit, astro
├── skills/headless-drupal/        # how Claude should sequence the tools
└── commands/drupal-headless.md    # /drupal-headless <folder> [frontend]
```

## Editing content from React, Vue or Angular

The React, Vue and Angular starters have two parts: a public site (article list and article pages) and a content editor at `/admin` (`http://localhost:5173/admin`, or `:4200` for Angular), modelled on Drupal's Content page. Drupal keeps content types, fields, form layout, roles and users; people create and edit content in the frontend.

The three share one framework-free layer in `templates/_shared/editor` (API calls, widget logic, JSON:API document building, routing helpers and the stylesheet). `frontend_scaffold` copies it to `src/lib` (with `.d.ts` types for Angular), so each framework only adds its own components.

- **Content page:** search, type and status filters, paging, and per-row Edit and Delete buttons that appear only when Drupal allows them.
- **Forms come from Drupal.** `/api/editor/form/node/<type>` returns the content type's form display in order, limited to the fields the signed-in user may edit. Add a field in Drupal's UI and it appears in the form, in all three frameworks. Base fields (published, author, date, promotion, URL alias, revision note) go in a sidebar, as in Claro.
- **Widgets:** text, textarea, rich text (Basic or Full HTML, with an HTML source view), summary, boolean switch, number, email, telephone, link, radio, checkbox and select options, reference search, image and file upload with alt text, date and timestamp, URL alias. Other widgets show a note and keep their value.
- **Saving** uses JSON:API with Drupal's session cookie and CSRF token, through the dev server proxy, so Drupal checks entity and field access on every request. A modified frontend can't do more than the role allows.

`editorial_setup` creates these accounts:

| User | Role | Can |
|---|---|---|
| `admin` | Administrator | everything; manages users, roles and content types in Drupal |
| `content-admin` | Content admin | create, edit and delete all content, including unpublished; set author, date, promotion |
| `content-editor` | Content editor | create content, edit and delete their own, publish or unpublish it |
| `test-user` | none | sign in only: sees "Your account can't manage content" |

Passwords are generated and written to `backend/test-users.local.json` (git-ignored, mode 600), never shown in tool output.

## Requirements

DDEV (1.24+), Docker, Node 20+, openssl.

If npm is set to a private registry that needs a login, `frontend_scaffold` writes the app and reports the 401; log in, or pass `npm_registry`, and call it again to finish the install.

If your network's DNS does not resolve `*.ddev.site`, DDEV needs `sudo` to add a hosts entry for each new project. The MCP server can't type a password, so `project_create` stops and asks you to run `ddev start` once in a terminal; calling it again resumes from there.

Tested on DDEV 1.25.4 with Drupal 11.4.14: create → install (minimal) → headless preset → sample content → config export, then JSON:API reads (200), writes blocked (405), lockdown (only `node--article`, `node--page`, `file`, `user` exposed), CORS preflight, Decoupled Router and the OAuth token endpoint.

The full `/drupal-headless` sequence was also run in a new folder (Drupal 11.4.14, React): project, install, preset, sample content, config export and React app, ending with the articles shown in a browser.

The content editor was tested in React, Vue and Angular against the same site, each with all four users: create an article (image upload with alt text, rich text, options, link, URL alias), validation messages, edit and save, delete; content-editor limited to their own content; content-admin setting author, date and sticky; test-user blocked; admin given the Drupal admin link; the wrong-password message.

All seven frontends were installed from npm, started, and checked to show the Drupal articles (server-rendered ones in the HTML, React/Vue/Angular in a browser). Templates are pinned to the versions tested: React 19.3, Vue 3.5, Angular 22.3, Next.js 16.5, Nuxt 4.7, SvelteKit 3.5, Astro 7.5, Vite 8.4.

**Drupal version:** `project_create` defaults to Drupal 11.4. On Drupal 11.5.0, installing JSON:API Extras (3.28.0, and the 3.29.0-beta1) throws a serialization error partway through its install. Pass `drupal_version: "latest"` once a JSON:API Extras release supports 11.5; until then the preset stops with an explanation instead of a raw PHP error.

On current Drupal 11 (checked on 11.4.14) the `standard` install profile adds no content types, so the flow installs `minimal` and adds the Basic HTML text format, Article and Basic page from core recipes. Without Basic HTML, body fields come back from JSON:API with empty `processed` HTML.

## Build

```bash
cd mcp/drupal-bootstrap && npm install && npm run build
```

## Install in Claude Code

For local development, load the folder directly:

```bash
claude --plugin-dir ./drupal-headless
```

To share it with a team, add it to a plugin marketplace repo and install it with `/plugin install drupal-headless@<marketplace>`.

Or register only the MCP server, straight from GitHub:

```bash
claude mcp add drupal-bootstrap -- npx -y github:drupalmind/drupal-headless-plugin
```

or from a clone:

```bash
claude mcp add drupal-bootstrap -- node /path/to/drupal-headless/mcp/drupal-bootstrap/dist/index.js
```

Other MCP clients use the same `npx -y github:drupalmind/drupal-headless-plugin` command; see the [repository README](../README.md#only-the-mcp-server-with-npx).

## Tools

| Tool | Does | Guard |
|---|---|---|
| `env_status` | DDEV/Docker status, project mode, URL, Drupal version | read-only |
| `project_create` | `ddev config` + `ddev start` + `composer create-project` (core or Drupal CMS) + Drush | empty folder only |
| `site_install` | `drush site:install`, admin UI for `minimal` (Toolbar, Claro, Field UI, config pages), config sync to `../config/sync`, one-time login link | `confirm` to reinstall |
| `headless_preset_apply` | Composer modules, `headless_api` recipe, OAuth keys in `keys/`, CORS, JSON:API lockdown, optional `next` | idempotent |
| `jsonapi_lockdown` | Disables JSON:API resources for config entities and private content; content types stay exposed | keeps resources you configured |
| `module_require` | `composer require drupal/<name>` | drupal.org projects only |
| `module_enable` | `drush pm:install` | machine names only |
| `config_export` | `drush config:export` | — |
| `config_import` | dry run (`config:status`), then `config:import` | `confirm` |
| `drush_run` | allowlisted drush commands | write commands need `confirm` |
| `sample_content_create` | Adds Basic HTML and the Article and Basic page types if missing, creates demo content owned by admin | 1–20 articles |
| `frontend_scaffold` | Writes the chosen starter, wires it to Drupal, `npm install`, records versions | empty target, or resumes a failed install |
| `editorial_setup` | Field UI and the `headless_editor` module, JSON:API writes, `content_admin` and `content_editor` roles, test users (passwords in `test-users.local.json`) | rerun after adding content types |

Commands run through `execFile` without a shell. Admin passwords are never returned; tools hand back `drush uli` links.

## What the headless preset changes

- Modules: `jsonapi`, `jsonapi_extras`, `consumers`, `simple_oauth`, `decoupled_router`, `path`, `pathauto`, `image`, `media` (+ `next`)
- JSON:API stays **read-only**; anonymous gets `access content`
- JSON:API lockdown: every config entity resource (blocks, views, roles…) and private content (`consumer`, `oauth2_token`, `shortcut`, `contact_message`, `path_alias`) is disabled through JSON:API Extras. Content bundles stay exposed, so a new content type shows up in `/jsonapi` without extra steps. Run `jsonapi_lockdown` again after enabling modules that add config entities.
- RSA keys in `<project>/keys/` (git-ignored), wired into `simple_oauth.settings`
- `web/sites/default/headless.services.yml` with CORS for the frontend origins, loaded from `settings.php`

## Smoke test

```bash
cd mcp/drupal-bootstrap
node test/call.mjs                                  # list tools
node test/call.mjs env_status '{"project_dir":"/abs/path"}'
```

## Next: MCP 2 (inside Drupal)

Content modeling tools (`content_type_create`, `field_add`, `jsonapi_resource_configure`, `oauth_consumer_create`, …) belong in a Drupal module exposing MCP over HTTP; evaluate the contributed `drupal/mcp` module as the base.
