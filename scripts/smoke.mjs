// End-to-end smoke test: drive the built server over stdio with a real MCP
// client. Run with: node scripts/smoke.mjs   (after `npm run build`)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const memDir = mkdtempSync(join(tmpdir(), "recall-smoke-"));

const transport = new StdioClientTransport({
  command: "node",
  args: ["dist/index.js"],
  env: { ...process.env, RECALL_MEMORY_DIR: memDir },
});

const client = new Client({ name: "smoke", version: "1.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
console.log("TOOLS:", tools.map((t) => t.name).join(", "));

await client.callTool({
  name: "recall_write",
  arguments: {
    name: "renewal-window",
    description: "mortgage renewal timing rules",
    type: "project",
    body: "Renew between 30 and 180 days. See [[renewal-policy]].",
  },
});
await client.callTool({
  name: "recall_write",
  arguments: {
    name: "weather-bot",
    description: "kalshi rain trading bot",
    type: "reference",
    body: "Trades on precipitation markets.",
  },
});

// Overwrite safety: a second write to an existing name must be refused...
const conflict = await client.callTool({
  name: "recall_write",
  arguments: { name: "renewal-window", description: "should be refused", type: "project", body: "nope" },
});
console.log("CONFLICT:", conflict.isError === true, "->", conflict.structuredContent.action);
// ...unless overwrite is explicitly set.
const overwritten = await client.callTool({
  name: "recall_write",
  arguments: { name: "renewal-window", description: "updated on purpose", type: "project", body: "Renew between 30 and 180 days. See [[renewal-policy]].", overwrite: true },
});
console.log("OVERWRITE:", overwritten.structuredContent.action);

const search = await client.callTool({
  name: "recall_search",
  arguments: { query: "renewal", response_format: "json" },
});
console.log("SEARCH:", search.structuredContent.results.map((r) => `${r.name}(${r.score})`).join(", "));

const links = await client.callTool({
  name: "recall_links",
  arguments: { name: "renewal-window" },
});
console.log("LINKS:", JSON.stringify(links.structuredContent));

await client.close();
console.log("OK");
