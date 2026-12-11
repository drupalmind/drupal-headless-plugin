import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { type Project, StepLog, composer, ddevDescribe, detectProject, drush, phpPath, resolveDir, run, tail } from "../runner.js";
import { corsServicesYaml, ensureSettingsBlock, writeSiteFile } from "../settings.js";
import { drupalPackage, machineName, origin, projectDir, versionConstraint } from "../validate.js";
import { guarded, ok } from "./util.js";

const HEADLESS_PACKAGES = [
  "drupal/jsonapi_extras",
  "drupal/consumers",
  "drupal/simple_oauth",
  "drupal/decoupled_router",
  "drupal/pathauto",
];

function recipesRoot(): string {
  if (process.env.DRUPAL_HEADLESS_RECIPES) return process.env.DRUPAL_HEADLESS_RECIPES;
  // dist/index.js -> <plugin>/recipes
  return resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "recipes");
}

/** Reads the top-level `install:` list from a recipe.yml (plain "  - name" lines). */
function recipeInstallList(file: string): string[] {
  const lines = readFileSync(file, "utf8").split("\n");
  const start = lines.findIndex((l) => /^install:\s*$/.test(l));
  if (start < 0) return [];
  const out: string[] = [];
  for (const l of lines.slice(start + 1)) {
    const m = l.match(/^\s+-\s+([a-z][a-z0-9_]*)\s*$/);
    if (m) out.push(m[1]);
    else if (/^\S/.test(l)) break;
  }
  return out;
}

function ensureGitignore(dir: string, entry: string) {
  const file = join(dir, ".gitignore");
  const current = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (!current.split("\n").includes(entry)) appendFileSync(file, `${current && !current.endsWith("\n") ? "\n" : ""}${entry}\n`);
}

/** Content entity types that should never be public, on top of every config entity type. */
// path_alias: Decoupled Router resolves paths, so the raw alias table need not be public.
const PRIVATE_CONTENT_TYPES = ["consumer", "oauth2_token", "shortcut", "contact_message", "path_alias"];

/**
 * Disables JSON:API resources the frontend has no use for: every config entity type
 * (blocks, views, actions…) plus PRIVATE_CONTENT_TYPES. Content bundles stay exposed,
 * so new content types appear automatically. Resources that already have a
 * jsonapi_resource_config are left as the site builder set them.
 */
const LOCKDOWN_PHP = `
$deny = json_decode('__DENY__', TRUE);
$etm = \\Drupal::entityTypeManager();
$storage = $etm->getStorage('jsonapi_resource_config');
$out = ['disabled' => [], 'already_disabled' => [], 'kept' => [], 'left_as_configured' => []];
foreach (\\Drupal::service('jsonapi.resource_type.repository')->all() as $rt) {
  $type = $rt->getEntityTypeId();
  $id = $type . '--' . $rt->getBundle();
  $existing = $storage->load($id);
  if ($existing) { $out[$existing->get('disabled') ? 'already_disabled' : 'left_as_configured'][] = $id; continue; }
  if ($rt->isInternal()) continue;
  $isConfig = $etm->getDefinition($type)->entityClassImplements('Drupal\\Core\\Config\\Entity\\ConfigEntityInterface');
  if (!$isConfig && !in_array($type, $deny, TRUE)) { $out['kept'][] = $id; continue; }
  $storage->create([
    'id' => $id,
    'disabled' => TRUE,
    'path' => $type . '/' . $rt->getBundle(),
    'resourceType' => $id,
    'resourceFields' => [],
  ])->save();
  $out['disabled'][] = $id;
}
echo PHP_EOL . 'HL_RESULT:' . json_encode($out) . PHP_EOL;
`;

type Lockdown = { disabled: string[]; already_disabled: string[]; kept: string[]; left_as_configured: string[] };

export async function lockdownJsonapi(p: Project, log: StepLog): Promise<Lockdown> {
  // The deny list is a constant above; no tool input reaches the PHP code.
  const code = LOCKDOWN_PHP.replace("__DENY__", JSON.stringify(PRIVATE_CONTENT_TYPES));
  const r = await log.step("disable unused JSON:API resources", drush(p, ["php:eval", code]));
  // Drush may print PHP notices first; take only the marked result line.
  const line = r.stdout.split("\n").find((l) => l.startsWith("HL_RESULT:"));
  if (!line) throw new Error(`Lockdown gave no result. drush said:\n${tail(r.stdout + r.stderr, 2000)}`);
  const res = JSON.parse(line.slice("HL_RESULT:".length));
  await log.step("drush cache:rebuild", drush(p, ["cache:rebuild"]));
  return res;
}

export function lockdownSummary(res: Lockdown): string {
  const lines = [
    `✔ JSON:API: ${res.disabled.length} resource${res.disabled.length === 1 ? "" : "s"} disabled now, ${res.already_disabled.length} already disabled, ${res.kept.length} exposed`,
    `  exposed: ${res.kept.join(", ") || "none"}`,
  ];
  if (res.left_as_configured.length) lines.push(`  enabled in JSON:API Extras, left as is: ${res.left_as_configured.join(", ")}`);
  return lines.join("\n");
}

export function registerHeadlessTools(server: McpServer) {
  server.registerTool(
    "headless_preset_apply",
    {
      title: "Apply headless preset",
      description:
        "Makes an installed Drupal site headless: requires and enables JSON:API Extras, Consumers, Simple OAuth, Decoupled Router and Pathauto through the headless_api recipe; keeps JSON:API read-only; generates OAuth keys outside the docroot; sets CORS for the frontend origins; optionally adds the Next.js module. Safe to run again.",
      inputSchema: {
        project_dir: projectDir,
        frontend_origins: z.array(origin).min(1).default(["http://localhost:3000"]).describe("Origins allowed by CORS"),
        with_next: z.boolean().default(false).describe("Also install drupal/next for Next.js preview and on-demand revalidation"),
        lock_down_jsonapi: z
          .boolean()
          .default(true)
          .describe("Disable JSON:API resources for config entities and private content (consumers, OAuth tokens); content types stay exposed"),
      },
    },
    guarded(async ({ project_dir, frontend_origins, with_next, lock_down_jsonapi }) => {
      const p = detectProject(resolveDir(project_dir));
      const log = new StepLog();

      const st = await drush(p, ["status", "--field=bootstrap"], 60_000);
      if (!st.ok || !/successful/i.test(st.stdout)) throw new Error("Drupal is not installed here yet. Run site_install first.");

      const packages = [...HEADLESS_PACKAGES, ...(with_next ? ["drupal/next"] : [])];
      await log.step(`composer require ${packages.join(" ")}`, composer(p, ["require", ...packages, "--no-interaction", "-W"]));

      const src = join(recipesRoot(), "headless_api");
      if (!existsSync(join(src, "recipe.yml"))) throw new Error(`Recipe not found at ${src}. Set DRUPAL_HEADLESS_RECIPES.`);
      const dest = join(p.dir, "recipes", "headless_api");
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(src, dest, { recursive: true });
      log.note("✔ copied recipe to recipes/headless_api");
      // Install the recipe's modules in a plain drush call first: installing them inside the
      // recipe's batch has failed with "The database connection is not serializable" on a fresh
      // site. The recipe then only applies its config, and skips modules already installed.
      const modules = recipeInstallList(join(dest, "recipe.yml"));
      const installed = await drush(p, ["pm:install", ...modules, "--yes"], 10 * 60_000);
      if (!installed.ok && /not serializable|Serialization of 'Closure'/.test(installed.stdout + installed.stderr)) {
        const core = await drush(p, ["status", "--field=drupal-version"]);
        throw new Error(
          `Installing the headless modules failed with a serialization error (Drupal core ${core.stdout.trim() || "?"}). ` +
            "This is a clash, found in testing, between JSON:API Extras 3.28.0 / 3.29.0-beta1 and Drupal core 11.5: the module ends up enabled but its install is cut short. " +
            "Create the project with drupal_version 11.4 (project_create's default), or wait for a JSON:API Extras release that supports 11.5.",
        );
      }
      await log.step(`drush pm:install ${modules.join(" ")}`, installed);
      await log.step("drush recipe headless_api", drush(p, ["recipe", phpPath(p, dest), "--yes"], 10 * 60_000));
      if (with_next) await log.step("drush pm:install next", drush(p, ["pm:install", "next", "--yes"]));

      // OAuth signing keys: outside the docroot, never committed.
      const keys = join(p.dir, "keys");
      mkdirSync(keys, { recursive: true, mode: 0o700 });
      const priv = join(keys, "private.key");
      const pub = join(keys, "public.key");
      if (!existsSync(priv)) {
        await log.step("generate OAuth private key", run("openssl", ["genrsa", "-out", priv, "2048"]));
        await log.step("derive OAuth public key", run("openssl", ["rsa", "-in", priv, "-pubout", "-out", pub]));
      } else {
        log.note("• OAuth keys already exist in keys/");
      }
      chmodSync(priv, 0o600);
      chmodSync(pub, 0o600);
      ensureGitignore(p.dir, "/keys/");
      await log.step(
        "set simple_oauth public key",
        drush(p, ["config:set", "simple_oauth.settings", "public_key", phpPath(p, pub), "--yes"]),
      );
      await log.step("set simple_oauth private key", drush(p, ["config:set", "simple_oauth.settings", "private_key", phpPath(p, priv), "--yes"]));

      writeSiteFile(p, "headless.services.yml", corsServicesYaml(frontend_origins));
      const cors = ensureSettingsBlock(
        p,
        "cors",
        "$settings['container_yamls'][] = $app_root . '/' . $site_path . '/headless.services.yml';",
      );
      log.note(`✔ CORS allowed for ${frontend_origins.join(", ")} (${cors === "added" ? "settings.php updated" : "settings.php already loads it"})`);
      await log.step("drush cache:rebuild", drush(p, ["cache:rebuild"]));
      if (lock_down_jsonapi) log.note(lockdownSummary(await lockdownJsonapi(p, log)));

      const url = (p.mode === "ddev" ? (await ddevDescribe(p.dir))?.url : undefined) ?? "<site-url>";
      log.note(`
Headless API is on:
  ${url}/jsonapi                          JSON:API index (read-only)
  ${url}/router/translate-path?path=/     path → entity resolver
  ${url}/oauth/token                      OAuth2 token endpoint
Next steps: create an OAuth consumer at ${url}/admin/config/services/consumer, then config_export.\nNew content types are exposed automatically; run jsonapi_lockdown again after adding modules.`);
      return ok(log.text());
    }),
  );

  server.registerTool(
    "jsonapi_lockdown",
    {
      title: "Lock down JSON:API",
      description:
        "Disables JSON:API resources a frontend never needs: all config entity types (blocks, views, actions, roles…) and private content (OAuth consumers and tokens, shortcuts, contact messages). Content bundles stay exposed. Resources already configured in JSON:API Extras are left alone. Run again after enabling modules.",
      inputSchema: { project_dir: projectDir },
    },
    guarded(async ({ project_dir }) => {
      const p = detectProject(resolveDir(project_dir));
      const log = new StepLog();
      log.note(lockdownSummary(await lockdownJsonapi(p, log)));
      log.note("Run config_export to record the change.");
      return ok(log.text());
    }),
  );

  server.registerTool(
    "module_require",
    {
      title: "Require Drupal modules",
      description: "Adds drupal.org projects with Composer (drupal/<name> only). Does not enable them; call module_enable after.",
      inputSchema: {
        project_dir: projectDir,
        packages: z.array(z.object({ name: drupalPackage, constraint: versionConstraint })).min(1).max(20),
      },
    },
    guarded(async ({ project_dir, packages }) => {
      const p = detectProject(resolveDir(project_dir));
      const specs = packages.map((x) => (x.constraint ? `${x.name}:${x.constraint}` : x.name));
      const log = new StepLog();
      await log.step(`composer require ${specs.join(" ")}`, composer(p, ["require", ...specs, "--no-interaction", "-W"]));
      return ok(log.text());
    }),
  );

  server.registerTool(
    "module_enable",
    {
      title: "Enable Drupal modules",
      description: "Enables modules already in the codebase (drush pm:install) and rebuilds caches.",
      inputSchema: { project_dir: projectDir, modules: z.array(machineName).min(1).max(30) },
    },
    guarded(async ({ project_dir, modules }) => {
      const p = detectProject(resolveDir(project_dir));
      const log = new StepLog();
      await log.step(`drush pm:install ${modules.join(" ")}`, drush(p, ["pm:install", ...modules, "--yes"], 10 * 60_000));
      await log.step("drush cache:rebuild", drush(p, ["cache:rebuild"]));
      log.note("Run config_export to record the change.");
      return ok(log.text());
    }),
  );
}
