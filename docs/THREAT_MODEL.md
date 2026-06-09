# Threat Model

A focused threat model for `recall`. The server is small and local, so the
model is correspondingly tight: the goal is to be explicit about what is and
isn't defended, not to imply enterprise hardening the design doesn't need.

## System and trust boundaries

`recall` runs as a **local stdio subprocess** of a single MCP client (Claude
Desktop, Claude Code, etc.) on one user's machine. It has no network listener,
no authentication layer, and no multi-tenancy. Its only inputs are JSON-RPC
tool calls arriving on stdin from the parent client; its only persistent state
is a directory of Markdown files.

```
[ User ] -> [ MCP Client / LLM ] --stdin/stdout--> [ recall server ] --fs--> [ MEMORY_DIR ]
                  (untrusted tool arguments)            (this code)        (user-owned files)
```

The key boundary: **tool arguments are attacker-influenceable.** An LLM can be
prompt-injected by content it reads elsewhere, so any argument it passes
(`name`, `query`, `body`) must be treated as untrusted, even though the human
behind the client is trusted.

## Assets

- The integrity of the memory directory (no file written or deleted outside it).
- The confidentiality of the user's other files (no read/write escaping `MEMORY_DIR`).
- Availability (a single malformed call shouldn't corrupt the store).

## Threats and mitigations

### T1: Path traversal (write/read/delete outside the store)
**Threat:** A crafted `name` like `../../.ssh/authorized_keys` causes a file
operation outside `MEMORY_DIR`.
**Mitigation (defense in depth, two independent layers):**
1. **Schema boundary** (`src/schemas/memory.ts`): `name` must match
   `^[a-z0-9]+(?:-[a-z0-9]+)*$`. No slashes, dots, or `..` can pass validation.
2. **Storage boundary** (`src/services/store.ts`): `resolveMemoryPath`
   re-validates against the same slug pattern and then verifies the resolved
   absolute path equals `join(root, name + ".md")` and still starts with
   `root + sep`. Either check failing throws before any I/O.
Tested in `tests/store.test.ts` ("rejects path-traversal names").

### T2: Resource exhaustion / oversized writes
**Threat:** A huge `body` or runaway writes fill the disk or bloat responses.
**Mitigation:** `body` is capped at `MAX_BODY_CHARS` (8,000) at the schema
boundary; `description` and `name` have length bounds; list/recall responses are
bounded by `limit` (max 100) and a `CHARACTER_LIMIT` constant. There is no
global quota on the number of memories (see Residual risks).

### T3: Malformed / corrupt memory files
**Threat:** A hand-edited or partially-written file has missing or invalid
frontmatter.
**Mitigation:** `parseMemory` throws on missing `description` or an invalid
`type`, surfacing corruption loudly rather than returning a half-formed memory.
The filename stem is the source of truth for identity, so file/frontmatter
`name` drift cannot silently mis-identify a memory.

### T4: Information disclosure through errors
**Threat:** Internal paths or stack traces leak to the client.
**Mitigation:** Tool handlers return actionable, non-revealing messages
(e.g. `No memory named 'x'.`). Unsafe-name errors name the input, not the
filesystem layout. The server logs only to stderr, never stdout (stdout carries
the protocol).

### T5: Accidental destructive action by the LLM
**Threat:** The model deletes or overwrites a memory the user didn't intend.
**Mitigation:** `recall_write` is safe by default: writing to a name that
already exists is refused and returns a `conflict` unless the caller passes
`overwrite: true`, so a durable memory is never clobbered without intent.
`recall_delete` is annotated `destructiveHint: true` so clients can gate or
confirm it, and deletes are idempotent (deleting a missing memory is a safe
no-op). Annotations are hints, not guarantees: the client remains responsible
for any confirmation UX.

## Out of scope (by design)

- **Authentication / authorization.** Single local user; the OS file
  permissions are the access control.
- **Encryption at rest.** Memories are plain Markdown by design (the user can
  read and edit them). Don't store secrets in memories; that's a usage
  contract, stated in the README.
- **Network attacks.** No listener exists. If wrapped in an HTTP transport
  later, DNS-rebinding protection and `Origin` validation would be required
  (per MCP guidance) and are noted here as a precondition for that change.

## Residual risks

- **No global memory quota.** A misbehaving client could create unboundedly
  many small files. Mitigation would be a max-count check in `writeMemory`;
  deferred as low-priority for a single-user local tool.
- **Frontmatter trust.** `gray-matter` parses arbitrary YAML; only the fields
  we read are validated. A maliciously crafted file could carry unused YAML.
  Since files are user-owned and never executed, impact is limited to the
  validated fields.
