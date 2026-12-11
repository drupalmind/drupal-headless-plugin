import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { StepFailed } from "../runner.js";

export function ok(text: string): CallToolResult {
  return { content: [{ type: "text", text }] };
}

export function fail(text: string): CallToolResult {
  return { content: [{ type: "text", text }], isError: true };
}

/** Turns thrown errors (validation, failed steps) into tool errors instead of protocol errors. */
export function guarded<A>(fn: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await fn(args);
    } catch (e) {
      if (e instanceof StepFailed) return fail(`Stopped at a failed step:\n${e.message}`);
      return fail(e instanceof Error ? e.message : String(e));
    }
  };
}

/** Removes lines that carry secrets from command output before it reaches the model. */
export function redact(text: string): string {
  return text
    .split("\n")
    .filter((l) => !/pass(word)?\s*:/i.test(l))
    .join("\n");
}
