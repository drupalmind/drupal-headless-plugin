import { chmodSync, existsSync, readFileSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import type { Project } from "./runner.js";

/** Drupal locks sites/default and settings.php after install; unlock briefly to write. */
function withWritable<T>(paths: string[], fn: () => T): T {
  const saved = paths.filter(existsSync).map((p) => [p, statSync(p).mode] as const);
  for (const [p, mode] of saved) chmodSync(p, mode | 0o200);
  try {
    return fn();
  } finally {
    for (const [p, mode] of saved) chmodSync(p, mode);
  }
}

export function siteDir(p: Project): string {
  return join(p.dir, p.docroot, "sites", "default");
}

/**
 * Appends a marked block to settings.php once. Appending puts it after the
 * DDEV include, so its values win.
 */
export function ensureSettingsBlock(p: Project, marker: string, php: string): "added" | "present" {
  const dir = siteDir(p);
  const file = join(dir, "settings.php");
  if (!existsSync(file)) throw new Error(`${file} not found; install Drupal first`);
  const tag = `// drupal-headless:${marker}`;
  if (readFileSync(file, "utf8").includes(tag)) return "present";
  withWritable([dir, file], () => appendFileSync(file, `\n${tag}\n${php.trim()}\n`));
  return "added";
}

export function writeSiteFile(p: Project, name: string, content: string): string {
  const dir = siteDir(p);
  const file = join(dir, name);
  withWritable([dir, file], () => writeFileSync(file, content));
  return file;
}

export function corsServicesYaml(origins: string[]): string {
  const list = origins.map((o) => `'${o}'`).join(", ");
  return `# Written by the drupal-headless plugin. Loaded from settings.php.
parameters:
  cors.config:
    enabled: true
    allowedHeaders: ['*']
    allowedMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']
    allowedOrigins: [${list}]
    allowedOriginsPatterns: []
    exposedHeaders: false
    maxAge: 1000
    supportsCredentials: true
`;
}
