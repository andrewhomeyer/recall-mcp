import matter from "gray-matter";
import type { Memory, MemoryType } from "../types.js";
import { MEMORY_TYPES } from "../types.js";

/** Matches [[wikilink]] references in a memory body. */
const WIKILINK_RE = /\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\]\]/g;

/** Extract the unique set of [[wikilink]] targets from a body, in order. */
export function extractLinks(body: string): string[] {
  const seen = new Set<string>();
  for (const match of body.matchAll(WIKILINK_RE)) {
    seen.add(match[1]);
  }
  return [...seen];
}

function isMemoryType(value: unknown): value is MemoryType {
  return typeof value === "string" && (MEMORY_TYPES as readonly string[]).includes(value);
}

/**
 * Serialize a memory to the on-disk Markdown-with-frontmatter format.
 * Links are derived from the body, so they are not written to frontmatter.
 */
export function serializeMemory(memory: Memory): string {
  return matter.stringify(memory.body.trimEnd() + "\n", {
    name: memory.name,
    description: memory.description,
    type: memory.type,
  });
}

/**
 * Parse an on-disk memory file back into a Memory. The `name` argument is the
 * filename stem and is treated as the source of truth for identity; the
 * frontmatter `name`, if present, is ignored to avoid file/frontmatter drift.
 *
 * Throws if required frontmatter is missing or malformed, so a corrupt file
 * surfaces loudly rather than silently producing a half-formed memory.
 */
export function parseMemory(name: string, raw: string): Memory {
  const { data, content } = matter(raw);

  const description = data.description;
  if (typeof description !== "string" || description.trim().length === 0) {
    throw new Error(`Memory '${name}' is missing a valid 'description' in its frontmatter`);
  }

  const type = data.type;
  if (!isMemoryType(type)) {
    throw new Error(
      `Memory '${name}' has invalid 'type' (got ${JSON.stringify(type)}); expected one of ${MEMORY_TYPES.join(", ")}`,
    );
  }

  const body = content.trim();
  return { name, description: description.trim(), type, body, links: extractLinks(body) };
}
