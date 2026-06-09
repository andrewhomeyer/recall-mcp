import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  MemoryNameSchema,
  MemoryTypeSchema,
  MemoryDescriptionSchema,
  MemoryBodySchema,
} from "../schemas/memory.js";
import { MEMORY_TYPES } from "../types.js";
import { DEFAULT_LIMIT } from "../constants.js";
import {
  writeMemory,
  readMemory,
  listMemories,
  deleteMemory,
} from "../services/store.js";
import { rankMemories } from "../services/ranking.js";
import { extractLinks } from "../services/frontmatter.js";
import {
  formatMemoryMarkdown,
  formatIndexMarkdown,
  formatScoredMarkdown,
  toSummary,
} from "../services/format.js";

/** Output format shared by read tools. */
const ResponseFormatSchema = z
  .enum(["markdown", "json"])
  .default("markdown")
  .describe("'markdown' for human-readable, 'json' for structured data");

const TypeFilterSchema = z
  .enum(MEMORY_TYPES as unknown as [string, ...string[]])
  .optional()
  .describe("Optional: restrict to a single memory type");

const LimitSchema = z
  .number()
  .int()
  .min(1)
  .max(100)
  .default(DEFAULT_LIMIT)
  .describe("Maximum number of results to return");

/** Build the text payload for a read tool that returns one memory. */
function memoryResult(memory: ReturnType<typeof toSummary> | null, markdown: string, format: string) {
  const text = format === "json" ? JSON.stringify(memory, null, 2) : markdown;
  return {
    content: [{ type: "text" as const, text }],
    structuredContent: memory ? { memory } : { memory: null },
  };
}

export function registerMemoryTools(server: McpServer): void {
  server.registerTool(
    "recall_write",
    {
      title: "Write Memory",
      description: `Create a new memory, or replace an existing one only when you explicitly allow it.

Persists one atomic fact as a Markdown file. This is safe by default: if a memory with the same name already exists, the write is refused and a conflict is returned, so a durable memory is never overwritten by accident. Pass overwrite: true to replace it on purpose. [[wikilink]] references in the body are detected automatically and exposed via recall_links.

Args:
  - name: kebab-case slug, also the filename (e.g. "renewal-window")
  - description: one-line summary; this is the primary signal recall ranks against
  - type: one of 'user', 'feedback', 'project', 'reference'
  - body: the fact itself, in Markdown; may reference other memories with [[name]]
  - overwrite: set true to replace an existing memory of the same name (default false)

Returns the stored memory and whether it was 'created' or 'updated', or a 'conflict' if a memory with that name already exists and overwrite is false.`,
      inputSchema: z.object({
        name: MemoryNameSchema,
        description: MemoryDescriptionSchema,
        type: MemoryTypeSchema,
        body: MemoryBodySchema,
        overwrite: z
          .boolean()
          .default(false)
          .describe("Replace an existing memory of the same name (default false)"),
      }).strict(),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ name, description, type, body, overwrite }) => {
      const existing = await readMemory(name);
      if (existing && !overwrite) {
        return {
          content: [{
            type: "text",
            text: `A memory named '${name}' already exists. Pass overwrite: true to replace it, or use a different name.`,
          }],
          structuredContent: { action: "conflict", memory: toSummary(existing) },
          isError: true,
        };
      }
      const memory = await writeMemory({
        name,
        description,
        type: type as never,
        body,
        links: extractLinks(body),
      });
      const action = existing ? "updated" : "created";
      return {
        content: [{ type: "text", text: `Memory '${name}' ${action}.` }],
        structuredContent: { action, memory: toSummary(memory) },
      };
    },
  );

  server.registerTool(
    "recall_get",
    {
      title: "Get Memory",
      description: `Fetch a single memory by name, including its full body.

Args:
  - name: the kebab-case slug of the memory
  - response_format: 'markdown' (default) or 'json'

Returns the memory, or a not-found message if no memory has that name.`,
      inputSchema: z.object({
        name: MemoryNameSchema,
        response_format: ResponseFormatSchema,
      }).strict(),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ name, response_format }) => {
      const memory = await readMemory(name);
      if (!memory) {
        return {
          content: [{ type: "text", text: `No memory named '${name}'.` }],
          structuredContent: { memory: null },
        };
      }
      return memoryResult(
        { ...toSummary(memory), body: memory.body } as never,
        formatMemoryMarkdown(memory),
        response_format,
      );
    },
  );

  server.registerTool(
    "recall_search",
    {
      title: "Search Memories (Recall)",
      description: `Recall memories relevant to a free-text query, ranked by relevance.

This is the primary retrieval tool. It scores every memory against the query
(a hit in the name outweighs the description, which outweighs the body),
drops non-matches, and returns the best results first.

Args:
  - query: free text to match against names, descriptions, and bodies
  - type: optional filter to a single memory type
  - limit: max results (default ${DEFAULT_LIMIT})
  - response_format: 'markdown' (default) or 'json'

Returns ranked matches with their relevance scores. Empty if nothing matches.`,
      inputSchema: z.object({
        query: z.string().min(1, "Query cannot be empty").max(200).describe("Free-text recall query"),
        type: TypeFilterSchema,
        limit: LimitSchema,
        response_format: ResponseFormatSchema,
      }).strict(),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ query, type, limit, response_format }) => {
      const all = await listMemories();
      const scored = rankMemories(query, all, { type: type as never, limit });
      const payload = {
        query,
        count: scored.length,
        results: scored.map((s) => ({ ...toSummary(s.memory), score: s.score })),
      };
      const text =
        response_format === "json"
          ? JSON.stringify(payload, null, 2)
          : formatScoredMarkdown(query, scored);
      return { content: [{ type: "text", text }], structuredContent: payload };
    },
  );

  server.registerTool(
    "recall_list",
    {
      title: "List Memories",
      description: `List stored memories (index view, no bodies), optionally filtered by type.

Args:
  - type: optional filter to a single memory type
  - limit: max results (default ${DEFAULT_LIMIT})
  - offset: number of results to skip, for pagination (default 0)
  - response_format: 'markdown' (default) or 'json'

Returns memory summaries plus pagination metadata.`,
      inputSchema: z.object({
        type: TypeFilterSchema,
        limit: LimitSchema,
        offset: z.number().int().min(0).default(0).describe("Results to skip for pagination"),
        response_format: ResponseFormatSchema,
      }).strict(),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ type, limit, offset, response_format }) => {
      const all = await listMemories();
      const filtered = type ? all.filter((m) => m.type === type) : all;
      const page = filtered.slice(offset, offset + limit);
      const payload = {
        total: filtered.length,
        count: page.length,
        offset,
        memories: page.map(toSummary),
        has_more: filtered.length > offset + page.length,
        ...(filtered.length > offset + page.length ? { next_offset: offset + page.length } : {}),
      };
      const text =
        response_format === "json"
          ? JSON.stringify(payload, null, 2)
          : formatIndexMarkdown(page);
      return { content: [{ type: "text", text }], structuredContent: payload };
    },
  );

  server.registerTool(
    "recall_links",
    {
      title: "Get Linked Memories",
      description: `Find memories connected to a given memory through [[wikilink]] references.

Args:
  - name: the memory whose connections you want
  - direction: 'outbound' (it links to), 'inbound' (links to it), or 'both' (default)

Returns the names of connected memories in each requested direction.`,
      inputSchema: z.object({
        name: MemoryNameSchema,
        direction: z.enum(["outbound", "inbound", "both"]).default("both").describe("Link direction to traverse"),
      }).strict(),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ name, direction }) => {
      const target = await readMemory(name);
      if (!target) {
        return {
          content: [{ type: "text", text: `No memory named '${name}'.` }],
          structuredContent: { name, outbound: [], inbound: [] },
        };
      }
      const all = await listMemories();
      const outbound = direction === "inbound" ? [] : target.links;
      const inbound =
        direction === "outbound"
          ? []
          : all.filter((m) => m.links.includes(name)).map((m) => m.name);
      const payload = { name, outbound, inbound };
      const text = [
        `# Links for '${name}'`,
        "",
        `**Outbound (${outbound.length}):** ${outbound.join(", ") || "none"}`,
        `**Inbound (${inbound.length}):** ${inbound.join(", ") || "none"}`,
      ].join("\n");
      return { content: [{ type: "text", text }], structuredContent: payload };
    },
  );

  server.registerTool(
    "recall_delete",
    {
      title: "Delete Memory",
      description: `Permanently delete a memory by name.

Args:
  - name: the kebab-case slug of the memory to delete

Returns whether a memory was deleted. Deleting a non-existent memory is a
safe no-op (returns deleted: false). This action cannot be undone.`,
      inputSchema: z.object({
        name: MemoryNameSchema,
      }).strict(),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ name }) => {
      const deleted = await deleteMemory(name);
      return {
        content: [
          { type: "text", text: deleted ? `Memory '${name}' deleted.` : `No memory named '${name}' to delete.` },
        ],
        structuredContent: { name, deleted },
      };
    },
  );
}
