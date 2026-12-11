// Usage: node test/call.mjs <tool> '<json args>'   (no tool → lists tools)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

const server = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const client = new Client({ name: "smoke", version: "0" });
await client.connect(new StdioClientTransport({ command: "node", args: [server], stderr: "inherit" }));
const [tool, json] = process.argv.slice(2);
if (!tool) {
  const { tools } = await client.listTools();
  for (const t of tools) console.log(`${t.name}  [${Object.keys(t.inputSchema.properties ?? {}).join(", ")}]`);
} else {
  const res = await client.callTool({ name: tool, arguments: JSON.parse(json ?? "{}") }, undefined, { timeout: 3_600_000 });
  console.log(res.isError ? "ERROR:" : "OK:");
  for (const c of res.content) console.log(c.text);
  if (res.isError) process.exitCode = 1;
}
await client.close();
