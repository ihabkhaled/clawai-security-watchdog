# Decision log

Every decision about this project, small ones too, newest first. Each line says what was decided, why, and what it replaces. A
decision that must always hold is also a rule in [AGENTS.md](../../AGENTS.md).

| Date       | Decision                                                                                                    | Why                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 2026-12-30 | Our own work is named by a short-lived signed pass: it labels an alert, it never hides it                   | Deploys and backups raised alarms, and a quiet switch would also hide an attacker           |
| 2026-12-30 | The list of trusted keys ships empty, and every entry ends within 180 days                                  | A public repository must not trust anybody's key, and a key must not be trusted for ever    |
| 2026-12-30 | An admin may block one address by hand, under every never-block rule and cap                                | Waiting for the detectors is too slow, and a hand block must not lock out an admin          |
| 2026-12-30 | An IPv4-mapped IPv6 source is read as the IPv4 it carries                                                   | `::ffff:a.b.c.d` slipped past the never-block and admin rules                               |
| 2026-12-31 | Everything that talks to your application (accounts, log rows, metrics) is an optional URL, off while empty | The watchdog must run beside any application, with no product-specific default              |
| 2026-12-31 | Log evidence caps are environment variables, not an admin settings screen                                   | This repository has no settings registry; adding one for eight numbers is not worth it      |
| 2026-12-25 | Dependabot does not offer a major of TypeScript for the service, or of the MongoDB image                    | The first fails to install next to typescript-eslint; the second is a data upgrade by hand  |
| 2026-12-25 | Nobody waits idle for a release: one agent follows it, the others keep working                              | Finished work piled up uncommitted while everybody waited for one deployment                |
| 2026-12-24 | The Node version is edited in `.nvmrc` only; images get it as a build argument                              | Floating `node:` tags and a floor repeated in a Dockerfile let builds drift unseen          |
| 2026-12-24 | Akinator is mandatory here, with no command, and this repository is the only knowledge base                 | The maintainer has no other wiki or tracker, and should never have to ask for documentation |
| 2026-12-24 | CI refuses a commit that changes code and no document                                                       | A reminder alone did not get everything written down                                        |
| 2026-12-24 | "Container missing" is raised only for a container that was seen running                                    | An optional service that never ran raised a false alarm                                     |
| 2026-12-24 | "Progress?" is answered with one board with bars                                                            | A list hides how far the whole job is                                                       |

Older decisions are in the [changelog](../../CHANGELOG.md) and the [architecture page](../architecture.md).
