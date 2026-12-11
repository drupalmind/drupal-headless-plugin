# drupal-headless-plugin

[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757?logo=claude&logoColor=white)](drupal-headless/README.md)
[![Drupal 11.4](https://img.shields.io/badge/Drupal-11.4-0678BE?logo=drupal&logoColor=white)](https://www.drupal.org/)
[![DDEV 1.24+](https://img.shields.io/badge/DDEV-1.24%2B-02A8E2)](https://ddev.com/)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Frontends](https://img.shields.io/badge/frontends-React%20%C2%B7%20Vue%20%C2%B7%20Angular%20%C2%B7%20Next%20%C2%B7%20Nuxt%20%C2%B7%20SvelteKit%20%C2%B7%20Astro-555)](drupal-headless/README.md#drupal-headless-claude-code-plugin)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Last commit](https://img.shields.io/github/last-commit/drupalmind/drupal-headless-plugin)](https://github.com/drupalmind/drupal-headless-plugin/commits/main)

A Claude Code plugin that sets up a local headless Drupal: Drupal 11 on DDEV as the backend (JSON:API, OAuth, CORS, decoupled routing), plus a frontend of your choice. Drupal's own admin comes ready for site building: the Toolbar admin menu, Claro as admin theme, Field UI and the configuration pages. The React, Vue and Angular starters include a content editor, where forms come from Drupal's form display and Drupal's roles decide what each user can do.

```
/drupal-headless ~/Sites/my-site react
```

## Install

You need [DDEV](https://ddev.com/get-started/) 1.24+ with Docker, Node.js 20+ and openssl.

In Claude Code (2.1.275 or later), run:

```
/plugin install drupal-headless --marketplace drupalmind/drupal-headless-plugin
```

That adds this repository as a marketplace and installs the plugin. Restart Claude Code, then check that `/mcp` lists `drupal-bootstrap` as connected.

On older versions, add the marketplace first, then install:

```
/plugin marketplace add drupalmind/drupal-headless-plugin
/plugin install drupal-headless@drupal-headless-plugin
```

The same commands work from a terminal as `claude plugin install …` and `claude plugin marketplace add …`.

### From a clone

To try it without installing, or to work on the plugin:

```bash
git clone https://github.com/drupalmind/drupal-headless-plugin.git
claude --plugin-dir drupal-headless-plugin/drupal-headless
```

The MCP server is committed already built (`dist/index.js`), so no `npm install` is needed to run it.

### Only the MCP server, with npx

Other MCP clients (Claude Desktop, Cursor, VS Code, and so on) can run the server straight from GitHub. Add this to the client's MCP config:

```json
{
  "mcpServers": {
    "drupal-bootstrap": {
      "command": "npx",
      "args": ["-y", "github:drupalmind/drupal-headless-plugin"]
    }
  }
}
```

In Claude Code without the plugin:

```bash
claude mcp add drupal-bootstrap --scope user -- npx -y github:drupalmind/drupal-headless-plugin
```

npx downloads the repository on first start and keeps a copy in its cache (`~/.npm/_npx`). If a newer version doesn't show up, delete that folder. To stay on one version, add a commit to the spec, as in `github:drupalmind/drupal-headless-plugin#<commit>`. With only the server you get the tools, but not the `/drupal-headless` command or the skill that walks Claude through setup. Ask for the steps by name: `env_status`, `project_create`, `site_install`, `headless_preset_apply`, `sample_content_create`, `frontend_scaffold`, `editorial_setup`.

### Update or remove

```
/plugin update drupal-headless
/plugin uninstall drupal-headless
```

## Use

Run `/drupal-headless <folder> <frontend>`, where the frontend is `react`, `vue`, `angular`, `next`, `nuxt`, `sveltekit`, `astro` or `none`. Or ask in your own words: *"Set up a local headless Drupal with a Vue frontend in ~/Sites/my-site."*

Everything else, including the frontends, the content editor and its test users, the MCP tools and what was tested, is in the [plugin README](drupal-headless/README.md).

## Local URLs

`<project>` is the DDEV project name, which defaults to the site folder's name; `ddev describe` in `backend/` shows it with the exact URLs. DDEV serves on ports 80/443 unless they're taken, in which case it uses 8080/8443 (as in `https://<project>.ddev.site:8443`).

**Drupal** (`https://<project>.ddev.site`)

| Page | Path |
|---|---|
| Sign in | `/user/login` |
| Admin dashboard | `/admin` |
| Content | `/admin/content` |
| Content types | `/admin/structure/types` |
| Fields and form layout of a type | `/admin/structure/types/manage/<type>/fields` and `…/form-display` |
| Users | `/admin/people` |
| Roles and permissions | `/admin/people/roles`, `/admin/people/permissions` |
| Themes | `/admin/appearance` (admin pages use Claro) |
| Config import and export | `/admin/config/development/configuration` |
| JSON:API resources (Extras) | `/admin/config/services/jsonapi/resource_types` |
| Recent log messages | `/admin/reports/dblog` |
| Mail sent by Drupal (Mailpit) | `https://<project>.ddev.site:8026` (or `:8025` over http) |

**APIs**

| Endpoint | Path |
|---|---|
| JSON:API index | `/jsonapi` |
| Articles | `/jsonapi/node/article` |
| Path to entity (Decoupled Router) | `/router/translate-path?path=/node/1` |
| OAuth token | `POST /oauth/token` |
| Content editor API | `/api/editor/me`, `/api/editor/content`, `/api/editor/form/node/<type>` |

**Frontend** (`npm run dev` in `frontend/`)

| Frontend | Site | Content editor |
|---|---|---|
| React, Vue | http://localhost:5173 | http://localhost:5173/admin |
| Angular | http://localhost:4200 | http://localhost:4200/admin |
| Next.js, Nuxt | http://localhost:3000 | none |
| SvelteKit | http://localhost:5173 | none |
| Astro | http://localhost:4321 | none |

To run two Vite apps at once, start the second with `npm run dev -- --port 5174`.

The content editor's test users (`admin`, `content-admin`, `content-editor`, `test-user`) and their passwords are in `backend/test-users.local.json`.

## DDEV commands

Run these in `backend/`.

| Command | Does |
|---|---|
| `ddev start` / `ddev stop` / `ddev restart` | start, stop or restart the project |
| `ddev describe` | URLs, ports, PHP and database versions |
| `ddev launch` / `ddev launch /admin` | open the site, or a page of it, in your browser |
| `ddev drush uli` | one-time sign-in link for the admin user |
| `ddev drush uli --name=content-editor` | one-time sign-in link for another user |
| `ddev drush cr` | rebuild caches |
| `ddev drush cex` / `ddev drush cim` | export config to `config/sync`, or import it |
| `ddev drush watchdog:show` | recent log messages |
| `ddev composer require drupal/<module>` | add a module |
| `ddev ssh` | shell in the web container |
| `ddev logs -f` | follow the web server log |
| `ddev mysql` | database shell |
| `ddev snapshot` / `ddev snapshot restore --latest` | save or restore the database |
| `ddev export-db --file=db.sql.gz` / `ddev import-db --file=db.sql.gz` | export or import the database |
| `ddev poweroff` | stop all DDEV projects |
| `ddev delete <project>` | remove the project's containers and database (files stay) |

After changing modules, fields or permissions, export config with `ddev drush cex` and commit `config/sync`.

## Develop

The MCP server is TypeScript in `drupal-headless/mcp/drupal-bootstrap`. After changing it, rebuild and commit `dist/index.js` with your source:

```bash
cd drupal-headless/mcp/drupal-bootstrap && npm install && npm run build
```

## License

[MIT](LICENSE)
