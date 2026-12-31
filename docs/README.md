# Documentation

## Install and run

- [Install guide](../INSTALL.md)
- [Configuration reference](configuration.md): every setting
- [Tuning guide](tuning-guide.md): too many or too few alerts, allow-lists
- [Address database](address-database.md): country and network of an address, offline
- [Sign-in feed](sign-in-feed.md): the endpoint your application serves so accounts and sessions can be watched

## Operate

- [Runbook: alert triage](runbooks/alert-triage.md): did the attack succeed?
- [Runbook: an attack was served](runbooks/served-attack.md)
- [Runbook: automatic blocking](runbooks/auto-block.md): install, undo, switch off
- [Runbook: our own work](runbooks/own-work-pass.md): signed passes, and blocking an address by hand
- [Runbook: the hash chain is broken](runbooks/broken-hash-chain.md)
- [Detector catalog](../src/catalog/detector-catalog.md): every alert kind in plain words
- [Glossary](glossary.md)
- [FAQ](faq.md)

## Understand and change

- [Architecture and data flow](architecture.md)
- [Data dictionary](data-dictionary.md)
- [API reference](api-reference.md)
- [Attack signature reference](signature-reference.md)
- [Outcome coverage](outcome-coverage.md): what each detector can prove, and which cannot fire
- [Roadmap](ROADMAP.md): known gaps
- [Decision log](decisions/README.md): what was decided and why
- [Lessons](../memory/README.md): what went wrong and how to avoid it
- [Akinator pass](../skills/akinator/SKILL.md): how every change is documented
- [Contributing](../CONTRIBUTING.md)
