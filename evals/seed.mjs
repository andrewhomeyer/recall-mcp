// Populate a memory store with a synthetic dataset for the evaluation suite.
// Usage: RECALL_MEMORY_DIR=/tmp/recall-eval node evals/seed.mjs   (after build)
//
// The data is entirely fictional (a made-up coffee roastery) so the eval is
// stable and contains no real or sensitive information.
import { writeMemory } from "../dist/services/store.js";
import { extractLinks } from "../dist/services/frontmatter.js";

const MEMORIES = [
  ["owner-profile", "Maya Okafor owns Tidepool Coffee", "user",
    "Maya Okafor is the founder and owner of Tidepool Coffee, a small roastery in Astoria. See [[shop-hours]]."],
  ["writing-tone", "How Maya likes copy written", "feedback",
    "Warm, concise, lowercase-friendly. No exclamation points."],
  ["shop-hours", "When the cafe is open", "reference",
    "Open Tuesday through Sunday, 7am to 3pm. Closed Mondays."],
  ["house-blend", "The Ebb house blend recipe", "project",
    "The Ebb is the house blend: Colombian and Ethiopian beans, medium roast. See [[roast-schedule]]."],
  ["roast-schedule", "When roasting happens", "project",
    "Beans are roasted on Mondays and Thursdays."],
  ["wholesale-clients", "Current wholesale accounts", "reference",
    "Three wholesale accounts: Driftwood Bakery, Cape Diner, and Fort George Inn."],
  ["subscription-tiers", "Coffee subscription options", "reference",
    "Two tiers: Tidepool Monthly ($18) and Tidepool Plus ($30, includes two bags)."],
  ["equipment", "Roasting equipment", "reference",
    "The roaster is a Loring S15 Falcon."],
  ["brand-colors", "Brand palette", "reference",
    "Brand colors are deep teal and sand."],
  ["newsletter-cadence", "When to send the newsletter", "feedback",
    "Send the newsletter on the first Tuesday of each month. Follow [[writing-tone]]."],
  ["origin-sourcing", "2026 sourcing goal", "project",
    "Goal for 2026: source one new single-origin coffee from Guatemala."],
];

for (const [name, description, type, body] of MEMORIES) {
  await writeMemory({ name, description, type, body, links: extractLinks(body) });
}
console.error(`Seeded ${MEMORIES.length} memories into ${process.env.RECALL_MEMORY_DIR || "~/.recall/memories"}`);
