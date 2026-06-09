import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Point the store at a throwaway temp directory BEFORE importing it, since
// constants.ts reads RECALL_MEMORY_DIR at module-eval time.
const dir = mkdtempSync(join(tmpdir(), "recall-test-"));
process.env.RECALL_MEMORY_DIR = dir;

const { writeMemory, readMemory, listMemories, deleteMemory, resolveMemoryPath } =
  await import("../src/services/store.js");
const { rankMemories } = await import("../src/services/ranking.js");
const { extractLinks } = await import("../src/services/frontmatter.js");

function makeMemory(name: string, description: string, type: any, body: string) {
  return { name, description, type, body, links: extractLinks(body) };
}

describe("store round-trip", () => {
  it("writes and reads a memory back faithfully", async () => {
    await writeMemory(makeMemory("renewal-window", "mortgage renewal timing", "project", "Renew between 30 and 180 days. See [[renewal-policy]]."));
    const got = await readMemory("renewal-window");
    expect(got).not.toBeNull();
    expect(got!.description).toBe("mortgage renewal timing");
    expect(got!.type).toBe("project");
    expect(got!.links).toEqual(["renewal-policy"]);
  });

  it("lists memories and recalls by relevance", async () => {
    await writeMemory(makeMemory("renewal-policy", "renewal reminder cadence", "reference", "Remind at 90 days."));
    await writeMemory(makeMemory("weather-bot", "kalshi rain trading", "reference", "Trades on precipitation."));

    const all = await listMemories();
    expect(all.map((m) => m.name).sort()).toEqual(["renewal-policy", "renewal-window", "weather-bot"]);

    const hits = rankMemories("renewal", all);
    expect(hits.map((h) => h.memory.name)).not.toContain("weather-bot");
    // name hit ("renewal-window") should outrank description-only hit ("renewal-policy")
    expect(hits[0].memory.name).toBe("renewal-window");
  });

  it("deletes a memory and reports existence correctly", async () => {
    expect(await deleteMemory("weather-bot")).toBe(true);
    expect(await deleteMemory("weather-bot")).toBe(false);
    expect(await readMemory("weather-bot")).toBeNull();
  });

  it("skips a corrupt file instead of breaking the whole list", async () => {
    await writeMemory(makeMemory("good-note", "a valid memory", "reference", "fine."));
    // A hand-edited file with no valid frontmatter. parseMemory would throw on it.
    writeFileSync(join(dir, "broken.md"), "this file has no frontmatter at all\n");
    const all = await listMemories();
    expect(all.some((m) => m.name === "good-note")).toBe(true);
    expect(all.some((m) => m.name === "broken")).toBe(false);
  });

  it("rejects path-traversal names at the storage boundary", () => {
    expect(() => resolveMemoryPath("../etc/passwd")).toThrow();
    expect(() => resolveMemoryPath("foo/bar")).toThrow();
    expect(() => resolveMemoryPath("..")).toThrow();
  });
});
