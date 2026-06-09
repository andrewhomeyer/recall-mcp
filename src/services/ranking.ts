import type { Memory, MemoryType, ScoredMemory } from "../types.js";
import { DEFAULT_LIMIT } from "../constants.js";

/**
 * Split text into lowercase alphanumeric tokens. Plumbing you may use when
 * scoring; not the interesting part.
 */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
}

/**
 * Per-field weights. A query token found in the name counts far more than one
 * found only in the description, which counts more than one found only in the
 * body. Each token is credited once per field it appears in, so a token that
 * shows up in several fields accumulates across them.
 */
const FIELD_WEIGHTS = { name: 10, description: 3, body: 1 } as const;

/**
 * Score how relevant a single memory is to a free-text query.
 * Higher means more relevant; 0 means no relevance at all (no query token
 * appears anywhere in the memory). Matching is case-insensitive via tokenize.
 * Pure: same inputs always yield the same output, no I/O.
 */
export function scoreMemory(query: string, memory: Memory): number {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) return 0;

  const fields: Array<[Set<string>, number]> = [
    [new Set(tokenize(memory.name)), FIELD_WEIGHTS.name],
    [new Set(tokenize(memory.description)), FIELD_WEIGHTS.description],
    [new Set(tokenize(memory.body)), FIELD_WEIGHTS.body],
  ];

  let score = 0;
  for (const token of queryTokens) {
    for (const [fieldTokens, weight] of fields) {
      if (fieldTokens.has(token)) score += weight;
    }
  }
  return score;
}

export interface RankOptions {
  /** Restrict to a single memory type before scoring. */
  type?: MemoryType;
  /** Maximum number of results to return. */
  limit?: number;
}

/**
 * Rank memories against a query: score each, drop non-matches (score 0),
 * sort by descending score, and return the top `limit`. Ties keep stable
 * input order (which `listMemories` sorts by name).
 */
export function rankMemories(
  query: string,
  memories: Memory[],
  options: RankOptions = {},
): ScoredMemory[] {
  const pool = options.type ? memories.filter((m) => m.type === options.type) : memories;
  const limit = options.limit ?? DEFAULT_LIMIT;

  return pool
    .map((memory) => ({ memory, score: scoreMemory(query, memory) }))
    .filter((scored) => scored.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
