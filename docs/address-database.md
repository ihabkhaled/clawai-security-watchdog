# Address database

Lets the watchdog say which country and network an attacking address belongs to, without sending that address to anyone.

It is optional. Without the files the watchdog still works: the address page says the database is not available, shows no
location, and still shows everything from your own data. The service never downloads anything and never does a live lookup.

## The files

| Variable                    | Default | File                                      | Size cap |
| --------------------------- | ------- | ----------------------------------------- | -------- |
| `WATCHDOG_IP_DATABASE_FILE` | unset   | IP ranges with country, network and owner | 128 MB   |
| `WATCHDOG_TOR_EXIT_FILE`    | unset   | optional: one Tor exit address per line   | 2 MB     |

The range file is plain text (not gzipped), tab or comma separated:

```
range_start	range_end	AS_number	country_code	AS_description
192.0.2.0	192.0.2.255	64500	US	EXAMPLE-NET
```

Where to get them. Check each site's licence terms before use.

- Ranges: <https://iptoasn.com/>, file `ip2asn-combined.tsv.gz` (IPv4 and IPv6).
- Tor exits: <https://check.torproject.org/torbulkexitlist>.

## Install

The compose file mounts the host directory `HOST_IP_DATA_DIR` (default `/var/lib/security-watchdog/ip`) read-only at
`/host/ip-data`. On the host:

```bash
sudo install -d -m 755 /var/lib/security-watchdog/ip
cd /var/lib/security-watchdog/ip
sudo curl -fsSL -o ip2asn.gz https://iptoasn.com/data/ip2asn-combined.tsv.gz
sudo sh -c 'gunzip -c ip2asn.gz > ip2asn-combined.tsv.new'
sudo chmod 644 ip2asn-combined.tsv.new
sudo mv ip2asn-combined.tsv.new ip2asn-combined.tsv
sudo rm ip2asn.gz
sudo curl -fsSL -o tor-exit.txt.new https://check.torproject.org/torbulkexitlist
sudo chmod 644 tor-exit.txt.new
sudo mv tor-exit.txt.new tor-exit.txt
```

Then set in `.env` and run `docker compose up -d`:

```bash
WATCHDOG_IP_DATABASE_FILE=/host/ip-data/ip2asn-combined.tsv
WATCHDOG_TOR_EXIT_FILE=/host/ip-data/tor-exit.txt
```

Mount the directory, not a single file. A single-file mount keeps showing the old file after `mv` replaces it.

## Refresh

Run the download commands again (weekly is enough for ranges, daily for Tor exits). No restart: the service rereads a file when
its modification time or size changes. Always write to a `.new` file and `mv` it, so the service never reads half a file.

## What you get

On the address page (`GET /api/admin/watchdog/addresses/:ip`): the location, what your own data holds about the address, and
tags:

| Tag                 | Comes from                                                          |
| ------------------- | ------------------------------------------------------------------- |
| `cloud-provider`    | the network's organisation name matches a list of hosting companies |
| `known-scanner`     | the organisation name matches a list of published research scanners |
| `tor-exit`          | the address is in the Tor exit file                                 |
| `previously-banned` | a `fail2ban-ban` event exists for it                                |

A tag is a hint. It never lowers a severity or hides an alert. The name lists are in `src/ip-intel/ip-intel.constants.ts`.

## When it says the database is not available

The service log has a `watchdog ip-intel:` warning with the path. Usual causes: the variable is unset or the path is not
mounted; the file is still gzipped, empty or an HTML error page; the file is not readable by the container user (uid 1001); the
file is over the size cap or has more than 2,000,000 lines.
