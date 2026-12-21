---
name: "DOX context"
description: "Read and maintain the repository AGENTS.md hierarchy."
applyTo: '**'
---

# DOX context

Use the repository's `AGENTS.md` hierarchy as durable context.

- Before editing, read the root `AGENTS.md` and every child `AGENTS.md` on the path to each target file.
- Treat the nearest file as the local contract and parent files as broader repository rules.
- Create a child `AGENTS.md` only for a durable boundary with distinct purpose, ownership, contracts, workflow or verification.
- After a meaningful change, update the nearest owning document when purpose, structure, responsibilities, contracts, constraints or verification changed.
- Refresh affected child indexes and remove stale or contradictory text.
- Record stable current facts. Exclude task history, temporary debugging notes and speculative plans.
- Re-read the applicable hierarchy in every working session.
