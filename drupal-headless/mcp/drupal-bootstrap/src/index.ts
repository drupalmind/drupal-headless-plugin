#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerConfigTools } from "./tools/config.js";
import { registerFrontendTools } from "./tools/frontend.js";
import { registerHeadlessTools } from "./tools/headless.js";
import { registerEditorialTools } from "./tools/editorial.js";
import { registerProjectTools } from "./tools/project.js";

const server = new McpServer(
  { name: "drupal-bootstrap", version: "0.1.0" },
  {
    instructions:
      "Installs Drupal with DDEV and configures it as a headless CMS. Typical order: env_status, project_create, site_install, headless_preset_apply, config_export, frontend_scaffold, and editorial_setup to edit content from the frontend. Every tool takes project_dir (absolute path). Tools with a confirm flag only report what they would do until confirm is true; ask the user before setting it.",
  },
);

registerProjectTools(server);
registerHeadlessTools(server);
registerConfigTools(server);
registerFrontendTools(server);
registerEditorialTools(server);

await server.connect(new StdioServerTransport());
