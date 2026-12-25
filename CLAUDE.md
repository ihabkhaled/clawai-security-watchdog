# Claude Code notes

Follow [AGENTS.md](AGENTS.md). It holds all the rules for this repository.

The short version:

- Nobody waits idle for a release; see "Always" in [AGENTS.md](AGENTS.md).
- **Akinator runs on every change, with no command** ([skills/akinator/SKILL.md](skills/akinator/SKILL.md)). Decisions, lessons and
  rules are written down in the same commit, however small. See "Akinator, on every change" in AGENTS.md.
- Read [docs/architecture.md](docs/architecture.md) before changing code, and [docs/ROADMAP.md](docs/ROADMAP.md) for known gaps.
- Documentation map: [docs/README.md](docs/README.md). Decisions: [docs/decisions/README.md](docs/decisions/README.md). Lessons:
  [memory/README.md](memory/README.md).
- The repository is public: no secrets, no real addresses, nothing private.
- The Node version lives in `.nvmrc` only: [skills/update-node.md](skills/update-node.md).
- Do not edit `src/main.ts` to add a watcher; add a folder under `src/watchers/`.
- Every event needs `rawEvidence.kind` and a catalog entry in `src/catalog/`.
- Before calling a change done: `npm run lint && npm run typecheck && npm test && npm run build`, and update the docs.
- Progress of two or more parts is one board with bars; see "Reporting progress" in AGENTS.md.
