# Lessons

What went wrong or surprised us, newest first, so nobody learns it twice. One entry per lesson: what happened, the cause, what to do.

## 2026-12-24: an alarm about something that never existed

- **What happened:** a container that was listed as known, but had never been started, was reported as missing.
- **Cause:** "known" was treated as "was running".
- **Do:** raise a "gone" alarm only for something that was seen present first. Test the never-seen case.
