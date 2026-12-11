# FAQ

Words are defined in the [glossary](glossary.md).

## Why so many Low alerts?

The internet is scanned all day. Bots ask every site for files like `.env` or `/etc/passwd`. A request that got nothing back is
graded Low.

One scan run is grouped into one alert. A group in which everything was refused at the edge is background noise: the main alert
list hides it, and the "Refused at edge" view shows it. Nothing is deleted or closed. A request that was served, caused a server
error or has an unknown outcome is never grouped.

## Is a 404 safe?

For that one request, yes: nothing was returned. It says nothing about the other requests from the same address. Check them:
[triage runbook, step 3](runbooks/alert-triage.md#3-check-the-related-events).

## What does "Sent in digest" mean?

The alert is Low, so it did not get its own message. It went into one summary with the other Low alerts. The digest goes out once
a day by default (`WATCHDOG_ALERT_DIGEST_INTERVAL_MS`). It does not mean anyone has looked at it or that it is closed.

## Why did the same attacker create several alerts?

Requests that got nothing back are grouped into one campaign alert while the run keeps going. You still see several alerts when:

- it paused for more than 10 minutes, so a new campaign started;
- it tried different kinds of attack;
- a request was served, caused a server error, had an unknown outcome or was a confirmed threat. Those keep their own alert, so
  they cannot hide inside a refused group.

To see everything one address did, search `ip:192.0.2.7` (use the real address) on the Events page.

## What can the watchdog not see?

- **Request bodies.** They are not logged. An attack inside a form or a JSON body is invisible to the log watcher.
- **What was in the answer.** It sees the status and the number of bytes, not the content.
- **Where a redirect went.** The follow-up request, if there is one, is graded on its own.
- **Anything whose watcher has no input.** Such a watcher shows as idle on the dashboard. An empty alert list does not prove that
  everything is monitored.

See also the [roadmap](ROADMAP.md) for things that are not built.

## Does it block attackers?

Not unless you turn it on. Then it blocks the address behind a confirmed attack for 24 hours, and you can undo it:
[auto-block](runbooks/auto-block.md). It never signs anyone out. fail2ban on your host can also ban on its own rules; the
watchdog records each ban.

## Does it use AI?

Only if you turn it on, with your own key. It then writes a short opinion about an alert. Secrets are removed first, spend is
capped per day, and it can never block, change or close anything. Detection is always rules.

## Does it send my data anywhere?

Only to the places you configure: your SMTP server, your webhook, the domains you list (certificate and outside checks), your
sign-in feed, and the AI provider if you turn AI advice on. The auto-block installer also downloads the public address lists
of the large search crawlers. Address location comes from a file you download; no address is looked up online.

## Why is a watcher idle?

Open the dashboard's heartbeats view. Each idle watcher shows a reason, for example `source-not-configured` (no URL set),
`host-collector-missing` (the host collector is not installed) or `host-collector-stale` (its files stopped updating). The
[install guide](../INSTALL.md) shows how to feed each one.

## Can I run it without Docker or without nginx?

The service is a plain Node program that needs MongoDB. The web detectors expect nginx-style access logs. Other proxies work only
if they can write the same format, see [INSTALL](../INSTALL.md).
