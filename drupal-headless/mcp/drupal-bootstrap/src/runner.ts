import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export type Mode = "ddev" | "local";

export interface Project {
  dir: string;
  mode: Mode;
  docroot: string;
}

export interface RunResult {
  ok: boolean;
  code: number | null;
  stdout: string;
  stderr: string;
  command: string;
}

const MAX_OUTPUT = 6000;
const DDEV_ROOT = "/var/www/html";

/** Runs a program without a shell, so arguments are never interpreted. */
export function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; timeoutMs?: number; env?: NodeJS.ProcessEnv } = {},
): Promise<RunResult> {
  const command = [cmd, ...args].join(" ");
  return new Promise((done) => {
    const child = execFile(
      cmd,
      args,
      {
        cwd: opts.cwd,
        timeout: opts.timeoutMs ?? 10 * 60_000,
        maxBuffer: 64 * 1024 * 1024,
        env: { ...process.env, ...opts.env },
      },
      (err, stdout, stderr) => {
        const code = err ? (typeof err.code === "number" ? err.code : null) : 0;
        const killed = err && (err as { killed?: boolean }).killed;
        done({
          ok: !err,
          code,
          stdout: stripAnsi(String(stdout ?? "")),
          stderr: stripAnsi(String(stderr ?? "")) + (killed ? `\n(timed out after ${Math.round((opts.timeoutMs ?? 600_000) / 1000)}s)` : ""),
          command,
        });
      },
    );
    // Give the child EOF on stdin: ddev/docker exec otherwise waits on an open pipe forever.
    child.stdin?.end();
  });
}

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g;
export function stripAnsi(s: string): string {
  return s.replace(ANSI, "");
}

/** Fails fast when the Docker daemon does not answer, instead of letting ddev hang. */
export async function assertDockerUp(): Promise<void> {
  const r = await run("docker", ["info", "--format", "{{.ServerVersion}}"], { timeoutMs: 20_000 });
  if (!r.ok) throw new Error("Docker is not responding (docker info failed or timed out). Start or restart Docker, then retry.");
}

export function tail(text: string, max = MAX_OUTPUT): string {
  const t = text.trim();
  return t.length > max ? `…(truncated)\n${t.slice(-max)}` : t;
}

/** Expands ~ and requires an absolute path. */
export function resolveDir(dir: string | undefined): string {
  const raw = dir ?? process.env.DRUPAL_PROJECT_DIR ?? process.cwd();
  const expanded = raw.startsWith("~") ? join(homedir(), raw.slice(1)) : raw;
  if (!isAbsolute(expanded)) {
    throw new Error(`project_dir must be an absolute path, got "${raw}"`);
  }
  return resolve(expanded);
}

export function detectProject(dir: string): Project {
  const ddevConfig = join(dir, ".ddev", "config.yaml");
  if (existsSync(ddevConfig)) {
    const m = readFileSync(ddevConfig, "utf8").match(/^docroot:\s*"?([^"\n]*)"?\s*$/m);
    return { dir, mode: "ddev", docroot: m?.[1]?.trim() || "web" };
  }
  if (existsSync(join(dir, "vendor", "bin", "drush"))) {
    return { dir, mode: "local", docroot: existsSync(join(dir, "docroot")) ? "docroot" : "web" };
  }
  return { dir, mode: "ddev", docroot: "web" };
}

export function drush(p: Project, args: string[], timeoutMs?: number): Promise<RunResult> {
  return p.mode === "ddev"
    ? run("ddev", ["drush", ...args], { cwd: p.dir, timeoutMs })
    : run(join(p.dir, "vendor", "bin", "drush"), args, { cwd: p.dir, timeoutMs });
}

export function composer(p: Project, args: string[], timeoutMs = 20 * 60_000): Promise<RunResult> {
  return p.mode === "ddev"
    ? run("ddev", ["composer", ...args], { cwd: p.dir, timeoutMs })
    : run("composer", args, { cwd: p.dir, timeoutMs });
}

/** Maps a host path inside the project to the path PHP sees (inside the DDEV container). */
export function phpPath(p: Project, hostPath: string): string {
  const rel = relative(p.dir, hostPath);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error(`${hostPath} is outside the project`);
  return p.mode === "ddev" ? [DDEV_ROOT, ...rel.split(sep)].join("/") : hostPath;
}

export async function ddevDescribe(
  dir: string,
): Promise<{ status?: string; url?: string; httpUrl?: string; name?: string } | null> {
  const r = await run("ddev", ["describe", "-j"], { cwd: dir, timeoutMs: 60_000 });
  if (!r.ok) return null;
  try {
    // ddev prints one JSON object per line; the last carries the result.
    const lines = r.stdout.trim().split("\n");
    const raw = JSON.parse(lines[lines.length - 1]).raw ?? {};
    return { status: raw.status, url: raw.primary_url, httpUrl: raw.httpurl, name: raw.name };
  } catch {
    return null;
  }
}

/** Collects step results so a failed multi-step tool reports what already happened. */
export class StepLog {
  private lines: string[] = [];

  async step(label: string, r: Promise<RunResult> | RunResult): Promise<RunResult> {
    const res = await r;
    this.lines.push(`${res.ok ? "✔" : "✘"} ${label}`);
    if (!res.ok) {
      const out = [res.stderr.trim(), res.stdout.trim()].filter(Boolean).join("\n");
      this.lines.push(`  $ ${res.command}`, indent(tail(out || `exit code ${res.code}`, 3000)));
      throw new StepFailed(this.text());
    }
    return res;
  }

  note(line: string) {
    this.lines.push(line);
  }

  text(): string {
    return this.lines.join("\n");
  }
}

export class StepFailed extends Error {}

function indent(s: string): string {
  return s
    .split("\n")
    .map((l) => `    ${l}`)
    .join("\n");
}
