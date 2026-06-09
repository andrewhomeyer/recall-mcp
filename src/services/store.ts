import { mkdir, readFile, writeFile, unlink, readdir } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { MEMORY_DIR, INDEX_FILENAME } from "../constants.js";
import type { Memory } from "../types.js";
import { parseMemory, serializeMemory } from "./frontmatter.js";

/** Re-validated at the storage boundary; never trust the caller's name. */
const SAFE_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Resolve a memory name to an absolute path that is provably inside the
 * memory directory. Two independent defenses:
 *   1. The name must match the safe-slug pattern (no separators, no dots).
 *   2. The resolved path must still sit under MEMORY_DIR after normalization.
 * Either failing throws, so a crafted name can never escape the store.
 */
export function resolveMemoryPath(name: string): string {
  if (!SAFE_NAME_RE.test(name)) {
    throw new Error(`Unsafe memory name: ${JSON.stringify(name)}`);
  }
  const root = resolve(MEMORY_DIR);
  const path = resolve(root, `${name}.md`);
  if (path !== join(root, `${name}.md`) || !path.startsWith(root + sep)) {
    throw new Error(`Resolved path escapes the memory directory: ${JSON.stringify(name)}`);
  }
  return path;
}

async function ensureDir(): Promise<string> {
  const root = resolve(MEMORY_DIR);
  await mkdir(root, { recursive: true });
  return root;
}

/** Persist a memory, then refresh the index. Returns the written memory. */
export async function writeMemory(memory: Memory): Promise<Memory> {
  await ensureDir();
  await writeFile(resolveMemoryPath(memory.name), serializeMemory(memory), "utf8");
  await rebuildIndex();
  return memory;
}

/** Load one memory by name. Returns null if it does not exist. */
export async function readMemory(name: string): Promise<Memory | null> {
  let raw: string;
  try {
    raw = await readFile(resolveMemoryPath(name), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  return parseMemory(name, raw);
}

/** Load every memory in the store, skipping the index file. */
export async function listMemories(): Promise<Memory[]> {
  const root = await ensureDir();
  const entries = await readdir(root);
  const memories: Memory[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".md") || entry === INDEX_FILENAME) continue;
    const name = entry.slice(0, -3);
    if (!SAFE_NAME_RE.test(name)) continue;
    try {
      const raw = await readFile(join(root, entry), "utf8");
      memories.push(parseMemory(name, raw));
    } catch (error) {
      // Isolate a single bad file (e.g. a malformed hand-edit) so it cannot
      // break listing, search, or the index. Warn on stderr and skip it.
      console.error(
        `recall: skipping unreadable memory '${entry}': ${(error as Error).message}`,
      );
    }
  }
  return memories.sort((a, b) => a.name.localeCompare(b.name));
}

/** Delete a memory. Returns true if it existed, false otherwise. */
export async function deleteMemory(name: string): Promise<boolean> {
  try {
    await unlink(resolveMemoryPath(name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
  await rebuildIndex();
  return true;
}

/** Regenerate MEMORY.md, the one-line-per-memory index loaded each session. */
export async function rebuildIndex(): Promise<void> {
  const root = await ensureDir();
  const memories = await listMemories();
  const lines = ["# Memory Index", ""];
  for (const m of memories) {
    lines.push(`- [${m.name}](${m.name}.md) (${m.type}): ${m.description}`);
  }
  await writeFile(join(root, INDEX_FILENAME), lines.join("\n") + "\n", "utf8");
}
