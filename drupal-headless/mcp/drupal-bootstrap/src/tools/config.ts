import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { StepLog, detectProject, drush, resolveDir, tail } from "../runner.js";
import { confirm, drushArg, projectDir } from "../validate.js";
import { guarded, ok, redact } from "./util.js";

/** Commands that only read, or only rebuild caches. */
const READ: Record<string, string> = {
  status: "core:status",
  "core:status": "core:status",
  requirements: "core:requirements",
  "core:requirements": "core:requirements",
  rq: "core:requirements",
  cst: "config:status",
  "config:status": "config:status",
  cget: "config:get",
  "config:get": "config:get",
  "pm:list": "pm:list",
  pml: "pm:list",
  ws: "watchdog:show",
  "watchdog:show": "watchdog:show",
  "field:info": "field:info",
  "views:list": "views:list",
  "state:get": "state:get",
  uli: "user:login",
  "user:login": "user:login",
  cr: "cache:rebuild",
  "cache:rebuild": "cache:rebuild",
};

/** Commands that change the database: need confirm. */
const WRITE: Record<string, string> = {
  updb: "updatedb",
  updatedb: "updatedb",
  cron: "core:cron",
  "core:cron": "core:cron",
  deploy: "deploy",
};

export function registerConfigTools(server: McpServer) {
  server.registerTool(
    "config_export",
    {
      title: "Export configuration",
      description: "Exports active configuration to the sync directory (../config/sync after site_install) so it can be committed.",
      inputSchema: { project_dir: projectDir },
    },
    guarded(async ({ project_dir }) => {
      const p = detectProject(resolveDir(project_dir));
      const log = new StepLog();
      const r = await log.step("drush config:export", drush(p, ["config:export", "--yes"]));
      // Drush prints the whole change table; keep the outcome lines only.
      const changed = ((r.stdout + r.stderr).match(/\|\s*(Create|Update|Delete)\s*\|/g) ?? []).length;
      const outcome = (r.stderr + "\n" + r.stdout).split("\n").filter((l) => /\[(success|error|warning)\]/i.test(l)).map((l) => l.trim());
      const hadTable = /Collection/.test(r.stdout + r.stderr);
      const syncDir = join(p.dir, "config", "sync");
      const files = existsSync(syncDir) ? readdirSync(syncDir).filter((f) => f.endsWith(".yml")).length : 0;
      const identical = /configuration is identical/i.test(r.stdout + r.stderr);
      const summary = changed ? `${changed} config items changed.` : identical || hadTable ? "No changes." : "Exported.";
      log.note([...outcome, `${summary}${files ? ` ${files} files in config/sync.` : ""}`].join("\n"));
      return ok(log.text());
    }),
  );

  server.registerTool(
    "config_import",
    {
      title: "Import configuration",
      description:
        "Imports configuration from the sync directory into the site. Without confirm it only shows the pending changes (config:status). Importing can delete content types and fields that are not in the sync directory.",
      inputSchema: { project_dir: projectDir, confirm },
    },
    guarded(async ({ project_dir, confirm }) => {
      const p = detectProject(resolveDir(project_dir));
      const log = new StepLog();
      if (!confirm) {
        const r = await log.step("drush config:status", drush(p, ["config:status", "--format=table"]));
        log.note(tail(r.stdout || r.stderr || "No differences.", 4000));
        log.note("\nDry run only. Call again with confirm: true to import.");
        return ok(log.text());
      }
      const r = await log.step("drush config:import", drush(p, ["config:import", "--yes"], 10 * 60_000));
      log.note(tail(r.stderr + "\n" + r.stdout, 3000));
      return ok(log.text());
    }),
  );

  server.registerTool(
    "drush_run",
    {
      title: "Run an allowed drush command",
      description: `Runs one drush command from an allowlist. Read-only: ${[...new Set(Object.values(READ))].join(", ")}. Needs confirm: ${[...new Set(Object.values(WRITE))].join(", ")}. Other commands are refused; use the dedicated tools instead.`,
      inputSchema: {
        project_dir: projectDir,
        command: z.string(),
        args: z.array(drushArg).max(20).default([]).describe("Arguments and options, e.g. [\"system.site\", \"--format=json\"]"),
        confirm,
      },
    },
    guarded(async ({ project_dir, command, args, confirm }) => {
      const read = READ[command];
      const write = WRITE[command];
      if (!read && !write) throw new Error(`"${command}" is not on the allowlist.`);
      if (args.some((a) => /^--(root|uri|php|alias-path|include|config)\b/.test(a) || a.startsWith("@"))) {
        throw new Error("Site selection and bootstrap options are not allowed here.");
      }
      if (write && !confirm) return ok(`${write} changes the database. Call again with confirm: true once the user agrees.`);
      const p = detectProject(resolveDir(project_dir));
      const cmd = read ?? write!;
      const extra = cmd === "user:login" ? ["--no-browser"] : write ? ["--yes"] : [];
      const log = new StepLog();
      const r = await log.step(`drush ${cmd} ${args.join(" ")}`.trim(), drush(p, [cmd, ...args, ...extra], 10 * 60_000));
      log.note(redact(tail(r.stdout || r.stderr, 6000)));
      return ok(log.text());
    }),
  );
}
