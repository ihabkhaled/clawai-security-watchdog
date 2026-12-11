#!/usr/bin/env python3
"""Downloads the address ranges that search and AI crawlers publish about themselves, so auto-block never blocks one.

Writes lines like `<cidr> <operator>;`, the format of the nginx `geo` block described in
deploy/nginx/security-watchdog-http.conf. An operator whose list cannot be fetched keeps its previous lines; if it has
none, nothing is written. A range broad enough to cover a slice of the internet, or private space, is dropped.

Usage: sudo python3 -I update-crawler-ranges.py [--out FILE]
Standard library only.
"""

from __future__ import annotations

import argparse
import ipaddress
import json
import os
import sys
import urllib.request
from typing import Any, Dict, List, Optional

DEFAULT_OUT = "/var/lib/security-watchdog/ip/crawler-ranges.conf"
MAX_BYTES = 8 * 1024 * 1024
TIMEOUT_SECONDS = 30
MIN_PREFIX = {4: 16, 6: 32}
GOOGLE = "https://developers.google.com/static/search/apis/ipranges/"
SOURCES = {
    "google": [
        GOOGLE + "googlebot.json",
        GOOGLE + "special-crawlers.json",
        GOOGLE + "user-triggered-fetchers.json",
        GOOGLE + "user-triggered-fetchers-google.json",
    ],
    "bing": ["https://www.bing.com/toolbox/bingbot.json"],
    "apple": ["https://search.developer.apple.com/applebot.json"],
    "duckduckgo": ["https://duckduckgo.com/duckduckbot.json"],
    "openai": [
        "https://openai.com/gptbot.json",
        "https://openai.com/searchbot.json",
        "https://openai.com/chatgpt-user.json",
    ],
    "perplexity": [
        "https://www.perplexity.ai/perplexitybot.json",
        "https://www.perplexity.ai/perplexity-user.json",
    ],
    "commoncrawl": ["https://index.commoncrawl.org/ccbot.json"],
}


def usable_range(value: Any) -> Optional[str]:
    if not isinstance(value, str):
        return None
    try:
        network = ipaddress.ip_network(value.strip(), strict=True)
    except ValueError:
        return None
    if network.prefixlen < MIN_PREFIX[network.version] or not network.is_global:
        return None
    return str(network)


def ranges_in(document: Any) -> List[str]:
    prefixes = document.get("prefixes") if isinstance(document, dict) else None
    if not isinstance(prefixes, list):
        raise ValueError("unknown format")
    found = []
    for item in prefixes:
        if isinstance(item, dict):
            network = usable_range(item.get("ipv4Prefix") or item.get("ipv6Prefix"))
            if network:
                found.append(network)
    if not found:
        raise ValueError("no usable range")
    return found


def fetch(url: str) -> Any:
    request = urllib.request.Request(url, headers={"User-Agent": "crawler-range-updater/1.0"})
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        if not response.geturl().startswith("https://"):
            raise ValueError("a redirect left https")
        body = response.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise ValueError("answer too large")
    return json.loads(body.decode("utf-8"))


def previous_lines(path: str) -> Dict[str, List[str]]:
    kept: Dict[str, List[str]] = {}
    try:
        with open(path, encoding="utf-8") as handle:
            for line in handle:
                parts = line.strip().rstrip(";").split()
                if len(parts) == 2 and usable_range(parts[0]):
                    kept.setdefault(parts[1], []).append(parts[0])
    except OSError:
        pass
    return kept


def main(argv: List[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=DEFAULT_OUT)
    out = parser.parse_args(argv).out
    previous = previous_lines(out)
    lines = ["# Written by update-crawler-ranges.py. Do not edit."]
    stale = []
    for operator, urls in SOURCES.items():
        try:
            ranges = [network for url in urls for network in ranges_in(fetch(url))]
        except (OSError, ValueError) as error:
            ranges = previous.get(operator, [])
            if not ranges:
                print("refused: no list for %s (%s); nothing written" % (operator, error), file=sys.stderr)
                return 1
            stale.append(operator)
        lines += ["%s %s;" % (network, operator) for network in sorted(set(ranges))]
    temporary = out + ".tmp"
    with open(temporary, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines) + "\n")
    os.chmod(temporary, 0o644)
    os.replace(temporary, out)
    print("wrote %d ranges to %s%s" % (len(lines) - 1, out, "; kept the old list of %s" % ", ".join(stale) if stale else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
