# Evaluation

These evaluations test whether an agent connected to `recall` can answer
realistic questions by storing and recalling memories. The dataset is a
fictional coffee roastery, so answers are stable and contain nothing sensitive.

## Files

- `seed.mjs` — populates a memory store with the synthetic dataset (11 memories).
- `evaluation.xml` — 10 question/answer pairs, verifiable by string comparison.

## How to run

1. Build the server:
   ```bash
   npm run build
   ```
2. Seed a throwaway store:
   ```bash
   RECALL_MEMORY_DIR=/tmp/recall-eval node evals/seed.mjs
   ```
3. Point an MCP client at the server with that same `RECALL_MEMORY_DIR`
   (see the example config in `../examples/claude_desktop_config.json`).
4. Ask the agent each question in `evaluation.xml`. A correct run answers each
   using `recall_search`, `recall_get`, and `recall_links` rather than guessing,
   and the answer string matches.

## What a good answer looks like

The questions are designed to require the tools:

- Most need `recall_search` to find the right memory, then reading its body.
- "What does newsletter-cadence link to?" requires `recall_links`.
- "What type is the writing-tone memory?" requires `recall_get` or `recall_list`.

An agent without memory access cannot answer these about a roastery it has
never heard of, which is the point: the eval measures whether the memory layer
actually delivers the stored facts back on demand.
