import { describe, it, expect } from "vitest";
import { scoreMemory, rankMemories } from "../src/services/ranking.js";
import type { Memory } from "../src/types.js";

function mem(partial: Partial<Memory> & { name: string }): Memory {
  return {
    description: "",
    type: "reference",
    body: "",
    links: [],
    ...partial,
  };
}

describe("scoreMemory", () => {
  it("scores a memory with no matching token as exactly 0", () => {
    const m = mem({ name: "weather-bot", description: "trades on rain", body: "kalshi" });
    expect(scoreMemory("renewal", m)).toBe(0);
  });

  it("matches case-insensitively", () => {
    const m = mem({ name: "renewal-window", description: "mortgage renewal timing" });
    expect(scoreMemory("RENEWAL", m)).toBeGreaterThan(0);
  });

  it("weights a name hit above a description-only hit above a body-only hit", () => {
    const inName = mem({ name: "renewal-window", description: "timing rules", body: "details" });
    const inDesc = mem({ name: "mortgage-rules", description: "the renewal timing", body: "details" });
    const inBody = mem({ name: "mortgage-rules", description: "timing rules", body: "the renewal date" });

    const nameScore = scoreMemory("renewal", inName);
    const descScore = scoreMemory("renewal", inDesc);
    const bodyScore = scoreMemory("renewal", inBody);

    expect(nameScore).toBeGreaterThan(descScore);
    expect(descScore).toBeGreaterThan(bodyScore);
    expect(bodyScore).toBeGreaterThan(0);
  });
});

describe("rankMemories", () => {
  const memories = [
    mem({ name: "renewal-window", description: "mortgage renewal timing", type: "project" }),
    mem({ name: "weather-bot", description: "kalshi rain trading", type: "reference" }),
    mem({ name: "renewal-policy", description: "renewal reminder cadence", type: "reference" }),
  ];

  it("returns only matches, sorted by descending score", () => {
    const results = rankMemories("renewal", memories);
    expect(results.map((r) => r.memory.name)).not.toContain("weather-bot");
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].score).toBeGreaterThanOrEqual(results[i].score);
    }
  });

  it("respects a type filter", () => {
    const results = rankMemories("renewal", memories, { type: "reference" });
    expect(results.every((r) => r.memory.type === "reference")).toBe(true);
  });

  it("respects the limit", () => {
    const results = rankMemories("renewal", memories, { limit: 1 });
    expect(results).toHaveLength(1);
  });
});
