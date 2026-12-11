import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { StepLog, assertDockerUp, ddevDescribe, detectProject, drush, resolveDir, run, tail } from "../runner.js";
import { ensureSettingsBlock } from "../settings.js";
import { ddevName, machineName, projectDir } from "../validate.js";
import { fail, guarded, ok, redact } from "./util.js";

export function registerProjectTools(server: McpServer) {
  server.registerTool(
    "env_status",
    {
      title: "Environment status",
      description:
        "Checks DDEV and Docker, and reports whether project_dir holds a Drupal project: mode, URL, Drupal version, bootstrap state. Call this first.",
      inputSchema: { project_dir: projectDir },
      annotations: { readOnlyHint: true },
    },
    guarded(async ({ project_dir }) => {
      const dir = resolveDir(project_dir);
      const [ddev, docker] = await Promise.all([
        run("ddev", ["--version"], { timeoutMs: 15_000 }),
        run("docker", ["info", "--format", "{{.ServerVersion}}"], { timeoutMs: 15_000 }),
      ]);
      const out: Record<string, unknown> = {
        project_dir: dir,
        ddev: ddev.ok ? ddev.stdout.trim() : "not found",
        docker: docker.ok ? `running (${docker.stdout.trim()})` : "not running or not installed",
        folder: !existsSync(dir) ? "missing" : readdirSync(dir).length === 0 ? "empty" : "has files",
      };
      const p = detectProject(dir);
      out.has_composer_json = existsSync(join(dir, "composer.json"));
      out.mode = existsSync(join(dir, ".ddev")) ? "ddev" : out.has_composer_json ? p.mode : "none";
      if (out.mode === "ddev") {
        const d = await ddevDescribe(dir);
        out.ddev_project = d ?? "could not describe";
      }
      if (out.has_composer_json) {
        const st = await drush(p, ["status", "--format=json"], 60_000);
        if (st.ok) {
          try {
            const s = JSON.parse(st.stdout);
            out.drupal = {
              version: s["drupal-version"],
              bootstrap: s.bootstrap ?? "not installed",
              db: s["db-status"],
              site_uri: s.uri,
              config_sync: s["config-sync"],
            };
          } catch {
            out.drupal = tail(st.stdout, 1000);
          }
        } else {
          out.drupal = "drush not available yet";
        }
      }
      return ok(JSON.stringify(out, null, 2));
    }),
  );

  server.registerTool(
    "project_create",
    {
      title: "Create Drupal project",
      description:
        "Creates a new Drupal 11 project with DDEV in an empty or missing folder: ddev config, ddev start, composer create-project, and Drush. Takes a few minutes. Does not install the site; call site_install next.",
      inputSchema: {
        project_dir: projectDir,
        template: z
          .enum(["recommended-project", "drupal-cms"])
          .default("recommended-project")
          .describe("recommended-project = plain core; drupal-cms = Drupal CMS with its recipes"),
        name: ddevName.optional().describe("DDEV project name; defaults to the folder name. Site URL becomes https://<name>.ddev.site"),
        php_version: z.enum(["8.3", "8.4", "8.5"]).optional(),
        drupal_version: z
          .enum(["11.4", "latest"])
          .default("11.4")
          .describe(
            "Core version for recommended-project. 11.4 is the newest the headless stack installs cleanly on: on 11.5.0, installing JSON:API Extras 3.28.0 (and 3.29.0-beta1) throws a serialization error. Use latest once JSON:API Extras supports it.",
          ),
      },
    },
    guarded(async ({ project_dir, template, name, php_version, drupal_version }) => {
      const dir = resolveDir(project_dir);
      // A folder with .ddev but no composer.json is a previous run that stopped early: resume it.
      const resuming = existsSync(join(dir, ".ddev", "config.yaml")) && !existsSync(join(dir, "composer.json"));
      if (!resuming && existsSync(dir) && readdirSync(dir).some((f) => f !== ".DS_Store")) {
        throw new Error(`${dir} is not empty. Pick an empty or new folder.`);
      }
      await assertDockerUp();
      const projectName = name ?? basename(dir).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
      ddevName.parse(projectName);
      mkdirSync(dir, { recursive: true });

      const log = new StepLog();
      const cfg = ["config", "--project-type=drupal11", "--docroot=web", `--project-name=${projectName}`];
      if (php_version) cfg.push(`--php-version=${php_version}`);
      if (resuming) log.note("• resuming: .ddev already configured (its database from the earlier attempt is kept; site_install will ask before replacing it)");
      else await log.step("ddev config", run("ddev", cfg, { cwd: dir, timeoutMs: 120_000 }));
      const started = await run("ddev", ["start", "-y"], { cwd: dir, timeoutMs: 10 * 60_000 });
      if (!started.ok && /sudo|hosts file/i.test(started.stdout + started.stderr)) {
        throw new Error(
          `ddev start needs a hosts-file entry for ${projectName}.ddev.site, which requires your password (your DNS does not resolve *.ddev.site).\n` +
            `Run this once in a terminal, then call project_create again (it resumes):\n  cd ${dir} && ddev start`,
        );
      }
      await log.step("ddev start", started);
      const pkg =
        template === "drupal-cms"
          ? "drupal/cms"
          : `drupal/recommended-project:${drupal_version === "latest" ? "^11" : `~${drupal_version}.0`}`;
      await log.step(
        `composer create-project ${pkg}`,
        run("ddev", ["composer", "create-project", pkg, "--no-interaction"], { cwd: dir, timeoutMs: 30 * 60_000 }),
      );
      if (!existsSync(join(dir, "vendor", "bin", "drush"))) {
        await log.step(
          "composer require drush/drush",
          run("ddev", ["composer", "require", "drush/drush", "--no-interaction"], { cwd: dir, timeoutMs: 15 * 60_000 }),
        );
      }
      const d = await ddevDescribe(dir);
      log.note(`\nProject ready at ${dir}${d?.url ? `, URL ${d.url}` : ""}. Next: site_install.`);
      return ok(log.text());
    }),
  );

  server.registerTool(
    "site_install",
    {
      title: "Install Drupal site",
      description:
        "Runs drush site:install on a project made by project_create (or any DDEV/Composer Drupal project), points config sync to ../config/sync so config lives in git, gives the minimal profile the admin menu (Toolbar), Field UI, the configuration sync pages and the Claro admin theme, and returns a one-time admin login link. Wipes the database if a site is already installed, so it needs confirm: true then.",
      inputSchema: {
        project_dir: projectDir,
        profile: machineName
          .default("minimal")
          .describe("minimal for a headless backend (add content types with sample_content_create or core recipes); standard adds the Olivero/Claro themes and more modules but, on current Drupal 11 (checked on 11.4.14), no content types; Drupal CMS uses drupal_cms_installer"),
        site_name: z.string().min(1).max(100).default("Headless Drupal"),
        admin_mail: z.string().email().default("admin@example.com"),
        confirm: z.boolean().optional().describe("Required only when a site is already installed: reinstalling erases it."),
      },
    },
    guarded(async ({ project_dir, profile, site_name, admin_mail, confirm }) => {
      const p = detectProject(resolveDir(project_dir));
      if (!existsSync(join(p.dir, "composer.json"))) throw new Error("No composer.json here. Run project_create first.");
      if (p.mode === "ddev") await assertDockerUp();
      const st = await drush(p, ["status", "--field=bootstrap"], 60_000);
      if (st.ok && /successful/i.test(st.stdout) && !confirm) {
        // Not done, so report it as a failure: a caller running steps in sequence must stop here.
        return fail(
          "Not installed: a Drupal site already exists here. Reinstalling deletes its database and content. Call again with confirm: true only if the user agrees.",
        );
      }
      const log = new StepLog();
      await log.step(
        `drush site:install ${profile}`,
        drush(
          p,
          [
            "site:install",
            profile,
            "--yes",
            `--site-name=${site_name}`,
            "--account-name=admin",
            `--account-mail=${admin_mail}`,
            `--site-mail=${admin_mail}`,
          ],
          20 * 60_000,
        ),
      );
      if (profile === "minimal") {
        // minimal leaves out Drupal's site-building UI. Add core's admin menu (Toolbar), Field UI (fields and
        // form layout), the configuration sync pages, and Claro as the admin theme.
        await log.step(
          "admin UI: drush pm:install toolbar field_ui config",
          drush(p, ["pm:install", "toolbar", "field_ui", "config", "--yes"]),
        );
        await log.step("admin theme: drush theme:install claro", drush(p, ["theme:install", "claro", "--yes"]));
        await log.step("use Claro for admin pages", drush(p, ["config:set", "system.theme", "admin", "claro", "--yes"]));
        await log.step("use Claro when editing content", drush(p, ["config:set", "node.settings", "use_admin_theme", "true", "--input-format=yaml", "--yes"]));
      }
      mkdirSync(join(p.dir, "config", "sync"), { recursive: true });
      const added = ensureSettingsBlock(p, "config-sync", "$settings['config_sync_directory'] = '../config/sync';");
      log.note(`${added === "added" ? "✔" : "•"} config sync directory set to ../config/sync`);
      await log.step("drush cache:rebuild", drush(p, ["cache:rebuild"]));
      const uli = await drush(p, ["user:login", "--no-browser"]);
      log.note(`\nOne-time admin login: ${uli.ok ? uli.stdout.trim() : "run drush uli"}`);
      log.note("The admin password was generated and not shown. Use the link above, then set one in the UI.");
      return ok(redact(log.text()));
    }),
  );
}
