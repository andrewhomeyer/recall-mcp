import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Root directory where memory files live. One Markdown file per memory.
 * Override with RECALL_MEMORY_DIR; defaults to ~/.recall/memories.
 */
export const MEMORY_DIR: string =
  process.env.RECALL_MEMORY_DIR?.trim() || join(homedir(), ".recall", "memories");

/** Filename of the human-readable index that lists every memory. */
export const INDEX_FILENAME = "MEMORY.md";

/** Maximum size of a single memory body, in characters. Keeps notes atomic. */
export const MAX_BODY_CHARS = 8_000;

/** Maximum characters returned in a single tool response before truncation. */
export const CHARACTER_LIMIT = 25_000;

/** Default number of results returned by recall/list operations. */
export const DEFAULT_LIMIT = 20;
