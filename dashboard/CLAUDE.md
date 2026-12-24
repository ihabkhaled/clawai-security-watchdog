# Dashboard notes

The rules are in [../AGENTS.md](../AGENTS.md), with the Akinator pass. This folder is its own package: run `npm ci`, `npm run typecheck`,
`npm test` and `npm run build` here. It is a static web UI that reads the admin routes in
[../docs/api-reference.md](../docs/api-reference.md); everything the API returns is hostile input when shown.
