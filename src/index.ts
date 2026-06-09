#!/usr/bin/env node
/**
 * recall-mcp-server
 *
 * An MCP server that gives any agent persistent, structured memory. Memories
 * are typed Markdown files with YAML frontmatter, recalled by relevance and
 * connected with [[wikilinks]]. Local, file-based, single-user: runs over
 * stdio as a subprocess of the MCP client.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { MEMORY_DIR } from "./constants.js";
import { registerMemoryTools } from "./tools/memory.js";

async function main(): Promise<void> {
  const server = new McpServer({
    name: "recall-mcp-server",
    version: "0.1.0",
  });

  registerMemoryTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // stdio servers must never write to stdout (it carries the protocol).
  console.error(`recall-mcp-server running on stdio. Memory dir: ${MEMORY_DIR}`);
}

main().catch((error) => {
  console.error("Fatal error starting recall-mcp-server:", error);
  process.exit(1);
});
