/**
 * Core domain types for the recall memory store.
 *
 * A "memory" is a single atomic fact stored as one Markdown file with YAML
 * frontmatter. The frontmatter carries the structured fields; the Markdown
 * body carries the fact itself and may reference other memories with
 * [[wikilink]] syntax.
 */

/** The kind of fact a memory holds. Mirrors a battle-tested taxonomy. */
export type MemoryType = "user" | "feedback" | "project" | "reference";

export const MEMORY_TYPES: readonly MemoryType[] = [
  "user",
  "feedback",
  "project",
  "reference",
] as const;

/** A fully-parsed memory, as loaded from disk. */
export interface Memory {
  /** Stable kebab-case slug. Also the filename stem. Unique per store. */
  name: string;
  /** One-line summary. This is the primary signal recall ranks against. */
  description: string;
  /** Classification of the fact. */
  type: MemoryType;
  /** The Markdown body: the fact itself. */
  body: string;
  /** Names of other memories referenced via [[wikilink]] in the body. */
  links: string[];
}

/** A memory paired with a relevance score produced by recall. */
export interface ScoredMemory {
  memory: Memory;
  /** Relevance to the query. Higher is more relevant. 0 means no match. */
  score: number;
}
