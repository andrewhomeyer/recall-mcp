import type { Memory, ScoredMemory } from "../types.js";

/** Render a single memory as human-readable Markdown. */
export function formatMemoryMarkdown(memory: Memory): string {
  const lines = [
    `# ${memory.name}`,
    "",
    `**Type:** ${memory.type}`,
    `**Description:** ${memory.description}`,
  ];
  if (memory.links.length > 0) {
    lines.push(`**Links:** ${memory.links.map((l) => `[[${l}]]`).join(", ")}`);
  }
  lines.push("", memory.body);
  return lines.join("\n");
}

/** Render a list of memories as a compact one-line-each index. */
export function formatIndexMarkdown(memories: Memory[]): string {
  if (memories.length === 0) return "No memories found.";
  const lines = [`# Memories (${memories.length})`, ""];
  for (const m of memories) {
    lines.push(`- **${m.name}** (${m.type}) — ${m.description}`);
  }
  return lines.join("\n");
}

/** Render ranked recall results, showing the relevance score. */
export function formatScoredMarkdown(query: string, scored: ScoredMemory[]): string {
  if (scored.length === 0) return `No memories matched "${query}".`;
  const lines = [`# Recall: "${query}" (${scored.length} match${scored.length === 1 ? "" : "es"})`, ""];
  for (const { memory, score } of scored) {
    lines.push(`- **${memory.name}** (${memory.type}, score ${score}) — ${memory.description}`);
  }
  return lines.join("\n");
}

/** Project a memory to its index-level fields (no body), for list payloads. */
export function toSummary(memory: Memory): {
  name: string;
  type: string;
  description: string;
  links: string[];
} {
  return {
    name: memory.name,
    type: memory.type,
    description: memory.description,
    links: memory.links,
  };
}
