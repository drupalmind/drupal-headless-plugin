import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { randomBytes } from "node:crypto";
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { StepLog, ddevDescribe, detectProject, drush, phpPath, resolveDir, tail } from "../runner.js";
import { projectDir } from "../validate.js";
import { guarded, ok } from "./util.js";

function modulesRoot(): string {
  if (process.env.DRUPAL_HEADLESS_MODULES) return process.env.DRUPAL_HEADLESS_MODULES;
  // dist/index.js -> <plugin>/modules
  return resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "modules");
}

/** The four accounts the editor is tested with; role ids are created below. */
const ACCOUNTS = [
  { name: "admin", role: "administrator", label: "Administrator: everything, including users and content types (in Drupal)" },
  { name: "content-admin", role: "content_admin", label: "Content admin: all content, including others' and unpublished" },
  { name: "content-editor", role: "content_editor", label: "Content editor: creates content and edits or deletes their own" },
  { name: "test-user", role: "", label: "Test user: signed in, no content permissions" },
];

const CREDENTIALS_FILE = "test-users.local.json";

/**
 * Creates the editorial roles with permissions for every content type that exists,
 * then the accounts, reading passwords from the credentials file (never from the
 * command line, so they stay out of process lists and tool output).
 */
const SETUP_PHP = `
use Drupal\\user\\Entity\\Role;
use Drupal\\user\\Entity\\User;
use Drupal\\node\\Entity\\NodeType;
$creds = json_decode(file_get_contents('__CREDS__'), TRUE);
$known = array_keys(\\Drupal::service('user.permissions')->getPermissions());
$grant = function (string $rid, string $label, array $perms) use ($known) {
  $role = Role::load($rid) ?: Role::create(['id' => $rid, 'label' => $label]);
  $added = [];
  foreach (array_intersect($perms, $known) as $p) { if (!$role->hasPermission($p)) { $role->grantPermission($p); $added[] = $p; } }
  $role->save();
  return $added;
};
$bundles = array_keys(NodeType::loadMultiple());
$editor = ['access content overview', 'view own unpublished content', 'administer node published status', 'use text format basic_html', 'create url aliases'];
foreach ($bundles as $b) { array_push($editor, "create $b content", "edit own $b content", "delete own $b content", "view $b revisions"); }
$admin = ['access content overview', 'bypass node access', 'administer nodes', 'view all revisions', 'revert all revisions', 'delete all revisions', 'use text format basic_html', 'create url aliases', 'access user profiles'];
$out = ['roles' => [], 'users' => [], 'bundles' => $bundles];
$out['roles']['content_editor'] = count($grant('content_editor', 'Content editor', $editor));
$out['roles']['content_admin'] = count($grant('content_admin', 'Content admin', $admin));
foreach ($creds['users'] as $u) {
  $existing = user_load_by_name($u['name']);
  if (!$existing && $u['name'] === 'admin') { $existing = User::load(1); }
  $account = $existing ?: User::create(['name' => $u['name'], 'mail' => $u['name'] . '@example.com', 'status' => 1]);
  // Setting a password ends the user's sessions, so only set it when it differs.
  if ($account->isNew() || !\\Drupal::service('password')->check($u['password'], (string) $account->getPassword())) { $account->setPassword($u['password']); }
  $account->activate();
  if ($u['role'] && Role::load($u['role']) && !$account->hasRole($u['role'])) { $account->addRole($u['role']); }
  $account->save();
  $out['users'][] = ['name' => $account->getAccountName(), 'uid' => (int) $account->id(), 'roles' => array_values($account->getRoles(TRUE)), 'created' => !$existing];
}
echo PHP_EOL . 'HL_RESULT:' . json_encode($out) . PHP_EOL;
`;

function ensureGitignore(dir: string, entry: string) {
  const file = join(dir, ".gitignore");
  const current = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (!current.split("\n").includes(entry)) appendFileSync(file, `${current && !current.endsWith("\n") ? "\n" : ""}${entry}\n`);
}

export function registerEditorialTools(server: McpServer) {
  server.registerTool(
    "editorial_setup",
    {
      title: "Set up editing from the frontend",
      description:
        "Lets the frontend create and edit content while Drupal keeps content types, fields, form layout, roles and users. Installs Field UI (so fields and form layout are managed in Drupal's admin) and the headless_editor module (/api/editor/*: signed-in user, content overview, each content type's form display limited to the fields the user may edit), allows JSON:API writes (still bound to Drupal permissions), creates the content_admin and content_editor roles with permissions for every existing content type, applies core's administrator_role recipe, and creates the users admin, content-admin, content-editor and test-user. Passwords are generated, written to test-users.local.json in the project (git-ignored) and not returned. Run it again after adding a content type so editors get permissions for it.",
      inputSchema: {
        project_dir: projectDir,
        create_users: z.boolean().default(true).describe("Create or update the four test accounts. Existing passwords in test-users.local.json are kept."),
      },
    },
    guarded(async ({ project_dir, create_users }) => {
      const p = detectProject(resolveDir(project_dir));
      const log = new StepLog();

      const src = join(modulesRoot(), "headless_editor");
      if (!existsSync(join(src, "headless_editor.info.yml"))) throw new Error(`Module not found at ${src}. Set DRUPAL_HEADLESS_MODULES.`);
      const dest = join(p.dir, p.docroot, "modules", "custom", "headless_editor");
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(src, dest, { recursive: true });
      log.note(`✔ copied headless_editor to ${p.docroot}/modules/custom`);

      // Field UI lets admins add fields and arrange the form in Drupal; the minimal profile leaves it off.
      await log.step("drush pm:install headless_editor field_ui", drush(p, ["pm:install", "headless_editor", "field_ui", "--yes"]));
      const adminRecipe = join(p.dir, p.docroot, "core", "recipes", "administrator_role");
      if (existsSync(adminRecipe)) await log.step("drush recipe administrator_role", drush(p, ["recipe", phpPath(p, adminRecipe), "--yes"]));
      await log.step("allow JSON:API writes", drush(p, ["config:set", "jsonapi.settings", "read_only", "0", "--yes"]));

      const credsFile = join(p.dir, CREDENTIALS_FILE);
      ensureGitignore(p.dir, CREDENTIALS_FILE);
      const previous = existsSync(credsFile) ? (JSON.parse(readFileSync(credsFile, "utf8")) as { users?: { name: string; password: string }[] }) : {};
      const url = (await ddevDescribe(p.dir).catch(() => null))?.url;
      const users = create_users
        ? ACCOUNTS.map((a) => ({
            name: a.name,
            role: a.role,
            about: a.label,
            password: previous.users?.find((u) => u.name === a.name)?.password ?? randomBytes(12).toString("base64url"),
          }))
        : [];
      writeFileSync(credsFile, JSON.stringify({ note: "Local test accounts. Do not reuse these passwords anywhere.", site: url, users }, null, 2) + "\n");
      chmodSync(credsFile, 0o600);

      // The credentials path is fixed by this tool; no tool input reaches the PHP code.
      const r = await log.step(
        create_users ? "create roles and users" : "create roles",
        drush(p, ["php:eval", SETUP_PHP.replace("__CREDS__", phpPath(p, credsFile))]),
      );
      const line = r.stdout.split("\n").find((l) => l.startsWith("HL_RESULT:"));
      if (!line) throw new Error(`Setup gave no result. drush said:\n${tail(r.stdout + r.stderr, 2000)}`);
      const res = JSON.parse(line.slice("HL_RESULT:".length)) as {
        roles: Record<string, number>;
        users: { name: string; uid: number; roles: string[]; created: boolean }[];
        bundles: string[];
      };
      await log.step("drush cache:rebuild", drush(p, ["cache:rebuild"]));

      log.note(`Roles cover content types: ${res.bundles.join(", ") || "none yet"}.`);
      for (const u of res.users) log.note(`  ${u.created ? "created" : "updated"} ${u.name} (${u.roles.join(", ") || "authenticated only"})`);
      if (res.users.length) log.note(`Passwords are in ${credsFile} (git-ignored, not shown here).`);
      log.note("Users, roles, content types, fields and form layout stay in Drupal's admin UI. Run config_export to record the changes.");
      return ok(log.text());
    }),
  );
}
