# Claude Code notes

Follow [AGENTS.md](AGENTS.md). It holds all the rules for this repository.

The short version:

- The repository is public: no secrets, no real addresses, nothing private.
- Do not edit `src/main.ts` to add a watcher; add a folder under `src/watchers/`.
- Every event needs `rawEvidence.kind` and a catalog entry in `src/catalog/`.
- Before calling a change done: `npm run lint && npm run typecheck && npm test && npm run build`, and update the docs.
- Progress of two or more parts is one board with bars; see "Reporting progress" in AGENTS.md.
