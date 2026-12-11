import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { StepLog, ddevDescribe, detectProject, drush, phpPath, resolveDir, run, tail } from "../runner.js";
import { projectDir } from "../validate.js";
import { lockdownJsonapi, lockdownSummary } from "./headless.js";
import { guarded, ok } from "./util.js";

interface Frontend {
  label: string;
  port: number;
  /** How the app reaches Drupal in dev. */
  access: "dev-proxy" | "server-fetch";
  /** Where the shared drupal.js goes; Angular ships its own typed copy. */
  sharedTo?: string;
  /** .env contents for the Drupal URL. */
  env?: (url: string) => string;
  /** Where the shared content editor goes (templates/_shared/editor): its modules, its stylesheet, and whether to add the .d.ts files. */
  editor?: { lib: string; style: string; types?: boolean };
}

export const FRONTENDS: Record<string, Frontend> = {
  // React, Vue and Angular get the public site plus the content editor (shared editor modules) instead of drupal.js.
  react: { label: "React (Vite)", port: 5173, access: "dev-proxy", env: (u) => `DRUPAL_URL=${u}\n`, editor: { lib: "src/lib", style: "src/style.css" } },
  vue: { label: "Vue (Vite)", port: 5173, access: "dev-proxy", env: (u) => `DRUPAL_URL=${u}\n`, editor: { lib: "src/lib", style: "src/style.css" } },
  angular: { label: "Angular (standalone)", port: 4200, access: "dev-proxy", editor: { lib: "src/lib", style: "src/styles.css", types: true } },
  next: { label: "Next.js (App Router)", port: 3000, access: "server-fetch", sharedTo: "lib/drupal.js", env: (u) => `DRUPAL_URL=${u}\n` },
  nuxt: { label: "Nuxt", port: 3000, access: "server-fetch", sharedTo: "server/utils/drupal.js", env: (u) => `NUXT_DRUPAL_URL=${u}\n` },
  sveltekit: { label: "SvelteKit", port: 5173, access: "server-fetch", sharedTo: "src/lib/drupal.js", env: (u) => `DRUPAL_URL=${u}\n` },
  astro: { label: "Astro", port: 4321, access: "server-fetch", sharedTo: "src/lib/drupal.js", env: (u) => `DRUPAL_URL=${u}\n` },
};

const FRAMEWORKS = Object.keys(FRONTENDS) as [string, ...string[]];

function templatesRoot(): string {
  if (process.env.DRUPAL_HEADLESS_TEMPLATES) return process.env.DRUPAL_HEADLESS_TEMPLATES;
  // dist/index.js -> <plugin>/templates
  return resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "templates");
}

/** Replaces "latest" with ^<installed version> so the project records what it was built with. */
function pinInstalledVersions(dir: string): string[] {
  const file = join(dir, "package.json");
  const pkg = JSON.parse(readFileSync(file, "utf8"));
  const pinned: string[] = [];
  for (const section of ["dependencies", "devDependencies"]) {
    for (const [name, range] of Object.entries<string>(pkg[section] ?? {})) {
      if (range !== "latest") continue;
      const installed = join(dir, "node_modules", name, "package.json");
      if (!existsSync(installed)) continue;
      const version = JSON.parse(readFileSync(installed, "utf8")).version;
      pkg[section][name] = `^${version}`;
      pinned.push(`${name}@${version}`);
    }
  }
  writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
  return pinned;
}

function writeApp(framework: string, fw: Frontend, target: string, url: string) {
  const src = join(templatesRoot(), framework);
  if (!existsSync(join(src, "package.json"))) throw new Error(`Template not found at ${src}. Set DRUPAL_HEADLESS_TEMPLATES.`);
  mkdirSync(target, { recursive: true });
  cpSync(src, target, { recursive: true });
  if (existsSync(join(target, "gitignore"))) renameSync(join(target, "gitignore"), join(target, ".gitignore"));
  if (fw.sharedTo) {
    mkdirSync(dirname(join(target, fw.sharedTo)), { recursive: true });
    cpSync(join(templatesRoot(), "_shared", "drupal.js"), join(target, fw.sharedTo));
  }
  if (fw.env) writeFileSync(join(target, ".env"), fw.env(url));
  if (fw.editor) {
    const shared = join(templatesRoot(), "_shared", "editor");
    mkdirSync(join(target, fw.editor.lib), { recursive: true });
    for (const file of readdirSync(shared)) {
      if (file === "style.css") cpSync(join(shared, file), join(target, fw.editor.style));
      else if (file.endsWith(".d.ts") ? fw.editor.types : file.endsWith(".js")) cpSync(join(shared, file), join(target, fw.editor.lib, file));
    }
  }
  if (framework === "angular") {
    // cookieDomainRewrite keeps Drupal's session cookie on the dev server's origin, for signing in.
    const route = { target: url, secure: false, changeOrigin: true, cookieDomainRewrite: { "*": "" } };
    const paths = ["/jsonapi", "/router", "/sites", "/api/editor", "/user/login", "/user/logout"];
    writeFileSync(join(target, "proxy.conf.json"), JSON.stringify(Object.fromEntries(paths.map((p) => [p, route])), null, 2) + "\n");
    writeFileSync(
      join(target, "src", "config.ts"),
      `// Written by frontend_scaffold.\nexport const DRUPAL_URL = ${JSON.stringify(url)};\nexport const SITE_NAME = "Headless Drupal";\n`,
    );
  }
  const pkgFile = join(target, "package.json");
  const pkg = JSON.parse(readFileSync(pkgFile, "utf8"));
  pkg.name = basename(target).toLowerCase().replace(/[^a-z0-9-]+/g, "-") || pkg.name;
  writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + "\n");
}

export function registerFrontendTools(server: McpServer) {
  server.registerTool(
    "frontend_scaffold",
    {
      title: "Scaffold frontend",
      description:
        `Creates a frontend app that lists Drupal articles over JSON:API, wired to the Drupal site. Frameworks: ${Object.entries(FRONTENDS)
          .map(([k, f]) => `${k} = ${f.label}, port ${f.port}`)
          .join("; ")}. React, Vue and Angular reach Drupal through their dev server proxy; Next.js, Nuxt, SvelteKit and Astro fetch on the server. ` +
        "Then runs npm install unless install is false.",
      inputSchema: {
        project_dir: projectDir,
        framework: z.enum(FRAMEWORKS),
        frontend_dir: z.string().optional().describe("Absolute path for the app; default: a 'frontend' folder next to the Drupal project"),
        drupal_url: z.string().url().optional().describe("Defaults to the DDEV http:// URL (no local certificate needed)"),
        install: z.boolean().default(true).describe("Run npm install"),
        npm_registry: z
          .string()
          .url()
          .optional()
          .describe("Registry for this install only, e.g. https://registry.npmjs.org/. Default: the user's npm config"),
      },
    },
    guarded(async ({ project_dir, framework, frontend_dir, drupal_url, install, npm_registry }) => {
      const fw = FRONTENDS[framework];
      const p = detectProject(resolveDir(project_dir));
      const target = frontend_dir ? resolveDir(frontend_dir) : join(dirname(p.dir), "frontend");
      if (target === p.dir) throw new Error("frontend_dir must differ from the Drupal project folder.");
      // A folder with our package.json but no node_modules is a scaffold whose install failed: resume it.
      const resuming = existsSync(join(target, "package.json")) && !existsSync(join(target, "node_modules"));
      if (!resuming && existsSync(target) && readdirSync(target).some((f) => f !== ".DS_Store")) {
        throw new Error(`${target} already exists and is not empty.`);
      }
      const d = drupal_url ? null : await ddevDescribe(p.dir);
      const url = (drupal_url ?? d?.httpUrl ?? d?.url)?.replace(/\/$/, "");
      if (!url) throw new Error("Could not find the Drupal URL. Start DDEV or pass drupal_url.");


      const log = new StepLog();
      if (resuming) {
        log.note(`• ${target} already has the app files; going straight to npm install`);
      } else {
        writeApp(framework, fw, target, url);
        log.note(`✔ ${fw.label} app written to ${target}, reading Drupal at ${url}`);
      }


      if (install) {
        const env = { CI: "1", NG_CLI_ANALYTICS: "false", ...(npm_registry ? { npm_config_registry: npm_registry } : {}) };
        const r = await run("npm", ["install", "--no-audit", "--no-fund"], { cwd: target, timeoutMs: 15 * 60_000, env });
        if (!r.ok && /E401|Unable to authenticate/.test(r.stdout + r.stderr)) {
          const reg = npm_registry ?? (await run("npm", ["config", "get", "registry"])).stdout.trim();
          log.note(
            `✘ npm install: registry ${reg} refused the request (401). The app files are in place.\n` +
              `  Log in to that registry (npm login --registry=${reg}) and run npm install in ${target},\n` +
              `  or call frontend_scaffold again (it resumes) with npm_registry set to a registry you can use.`,
          );
          return ok(log.text());
        }
        await log.step("npm install", r);
        const pinned = pinInstalledVersions(target);
        if (pinned.length) log.note(`✔ versions recorded: ${pinned.join(", ")}`);
      } else {
        log.note("• npm install skipped");
      }

      log.note(
        `\nStart it:\n  cd ${target} && npm run dev\nThen open http://localhost:${fw.port}\n` +
          (fw.access === "dev-proxy"
            ? "In dev the app calls /jsonapi on its own port and the dev server forwards to Drupal, so no CORS change is needed. For production, serve it behind the same domain or add its origin to CORS."
            : "The app fetches from Drupal on the server, so the browser never calls Drupal directly.") +
          (fw.editor
            ? `\nThe content editor is at http://localhost:${fw.port}/admin. Run editorial_setup once so Drupal serves its forms and accepts writes.`
            : ""),
      );
      return ok(log.text());
    }),
  );

  server.registerTool(
    "sample_content_create",
    {
      title: "Create sample content",
      description:
        "Makes sure the site has the Basic HTML text format and the Article and Basic page content types (Drupal core recipes basic_html_format_editor, article_content_type and page_content_type; a minimal install has none of them, and on current Drupal 11 (checked on 11.4.14) no install profile adds the content types), then creates published demo articles and an About page so a new frontend has something to show.",
      inputSchema: { project_dir: projectDir, count: z.number().int().min(1).max(20).default(3).describe("Number of sample articles") },
    },
    guarded(async ({ project_dir, count }) => {
      const p = detectProject(resolveDir(project_dir));
      const log = new StepLog();
      // [what, PHP that is true when it exists, core recipe that adds it]
      const needs: [string, string, string][] = [
        // Without this format, body fields render as empty `processed` HTML in JSON:API.
        ["Basic HTML text format", "\\Drupal\\filter\\Entity\\FilterFormat::load('basic_html')", "basic_html_format_editor"],
        ["article content type", "\\Drupal\\node\\Entity\\NodeType::load('article')", "article_content_type"],
        ["page content type", "\\Drupal\\node\\Entity\\NodeType::load('page')", "page_content_type"],
      ];
      let addedRecipe = false;
      for (const [what, check, recipeName] of needs) {
        const has = await drush(p, ["php:eval", `echo PHP_EOL . 'HL:' . (${check} ? 1 : 0);`]);
        if (/HL:1/.test(has.stdout)) {
          log.note(`• ${what} already exists`);
          continue;
        }
        const recipe = join(p.dir, p.docroot, "core", "recipes", recipeName);
        if (!existsSync(recipe)) throw new Error(`No ${what} and no core recipe ${recipeName} (needs Drupal 10.3+).`);
        await log.step(`add ${what} (core recipe ${recipeName})`, drush(p, ["recipe", phpPath(p, recipe), "--yes"], 10 * 60_000));
        addedRecipe = true;
      }
      // The recipes enable modules (the text editor, for one) whose config entities JSON:API would
      // expose. If the headless preset already locked JSON:API down, lock the new ones too.
      if (addedRecipe) {
        const extras = await drush(p, ["php:eval", "echo PHP_EOL . 'HL:' . (\\Drupal::moduleHandler()->moduleExists('jsonapi_extras') ? 1 : 0);"]);
        if (/HL:1/.test(extras.stdout)) log.note(lockdownSummary(await lockdownJsonapi(p, log)));
      }
      const php = `
$titles = ['Welcome to your headless site', 'Drupal is serving this over JSON:API', 'Edit me in Drupal and reload the frontend'];
for ($i = 0; $i < ${count}; $i++) {
  \\Drupal\\node\\Entity\\Node::create([
    'type' => 'article',
    'title' => $titles[$i % 3] . ($i >= 3 ? ' #' . ($i + 1) : ''),
    'body' => ['value' => '<p>Sample article created by the drupal-headless plugin. Edit or delete it in Drupal.</p>', 'format' => 'basic_html'],
    'status' => 1,
    'promote' => 1,
    'uid' => 1,
  ])->save();
}
\\Drupal\\node\\Entity\\Node::create([
  'type' => 'page',
  'title' => 'About',
  'body' => ['value' => '<p>A Basic page from Drupal. Pages are at /jsonapi/node/page.</p>', 'format' => 'basic_html'],
  'status' => 1,
  'uid' => 1,
])->save();
echo PHP_EOL . 'HL:ok';`;
      const r = await log.step(`create ${count} sample articles and an About page`, drush(p, ["php:eval", php]));
      if (!/HL:ok/.test(r.stdout)) throw new Error(`Content creation gave no confirmation:\n${tail(r.stdout + r.stderr, 1500)}`);
      await log.step("drush cache:rebuild", drush(p, ["cache:rebuild"]));
      log.note("Run config_export to record the new content types.");
      return ok(log.text());
    }),
  );
}
