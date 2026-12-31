# Lessons

What went wrong or surprised us, newest first, so nobody learns it twice. One entry per lesson: what happened, the cause, what to do.

## 2026-12-31: a sync carried one feature and left others behind

- **What happened:** code added upstream over several days was missing here; only the feature last worked on had been ported.
- **Cause:** the sync was written per feature, not by listing every change since the last one.
- **Do:** list every change to the service since the last sync, port it or record why not.

## 2026-12-24: the Node version was written in several places

- **What happened:** two Dockerfiles and CI each named a Node line (26, 22), and the floor check in the service image
  allowed releases that newer security fixes had made unsafe.
- **Cause:** a floating tag and a hand-copied list, with nothing comparing them.
- **Do:** change `.nvmrc`, run `node tools/node-runtime.mjs --sync`. CI refuses the rest.

## 2026-12-24: an alarm about something that never existed

- **What happened:** a container that was listed as known, but had never been started, was reported as missing.
- **Cause:** "known" was treated as "was running".
- **Do:** raise a "gone" alarm only for something that was seen present first. Test the never-seen case.

## 2026-12-30: an address written two ways

- **What happened:** the never-block and admin rules compared text, so `::ffff:a.b.c.d` was a different address from `a.b.c.d`.
- **Cause:** one host has more than one spelling.
- **Do:** compare addresses in one canonical form, and test the mapped spelling wherever an address is allowed or refused.
