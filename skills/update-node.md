# Change the Node version

Use for a Node security release or a new release line.

1. Confirm the fixed version in the release notes on nodejs.org.
2. Write it, exact (`x.y.z`), into `.nvmrc`.
3. `node tools/node-runtime.mjs --sync` rewrites `node-runtime.yml`.
4. After a security release, raise `FLOORS` and `ENGINES` in `tools/node-runtime.mjs`, and copy `ENGINES` into `engines.node` in
   both `package.json` files and the root entry of both lockfiles.
5. `node --test tools/node-runtime.test.mjs` and `node tools/node-runtime.mjs --check`.
6. `docker compose build --pull`, then `docker compose up -d`.

A plain `docker build` needs `--build-arg NODE_VERSION="$(cat .nvmrc)"`. Dependabot cannot raise the version, because no
Dockerfile names one: watch the Node release notes.
