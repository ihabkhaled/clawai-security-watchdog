# Attack signature reference

What the log watcher recognises in one nginx access-log line, and what it deliberately does not.

Code: `src/watchers/log/detectors/attack-signature.detector.ts` and `src/watchers/log/signatures/`. What each alert kind means
and what to do about it: [detector catalog](../src/catalog/detector-catalog.md).

## What is read

The path, the query, the referer and the user agent. Each is matched twice: as typed (lower-cased) and normalised.

Normalising: lower-case; decode `%xx`, IIS `%uxxxx`, nginx's own `\xHH` log escapes and JSON's `\u00HH` up to **3 rounds**; turn
the overlong UTF-8, full-width and other look-alike spellings of `.`, `/` and `\` into those characters; read `+` as a space in the query only; drop NUL bytes; turn `\` into
`/`; collapse repeated slashes (the `//` of `scheme://` stays). Only the first 16,384 characters of each part are read. Anything
encoded more than 3 deep is matched as it stands after the third round.

## Families

| Category              | Looked for in | Matches                                                                                                                                                                                                                                                                                                                                                                                                                             | Deliberately does not match                                                                                                 |
| --------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `sqli`                | all four      | `union ... select`, `or 1=1`, `' or '1'='1`, `sleep(n)`, `benchmark(`, `; drop table`, `xp_cmdshell`; weak: `select ... from` with SQL structure around it                                                                                                                                                                                                                                                                          | a slug such as `/select-the-best-model-from-the-list`; "union" alone                                                        |
| `xss`                 | all four      | `<script`, `<img ... onerror`; weak: `javascript:`, `onerror=` / `onload=` / `onmouseover=`, `document.cookie`                                                                                                                                                                                                                                                                                                                      | the word "javascript"; `version=`                                                                                           |
| `path-traversal`      | all four      | two or more `../`, encoded or double-encoded dot-dot-slash, overlong forms, `/etc/passwd`, `/etc/shadow`, `/proc/self/environ`, `win.ini`, `/@fs/`                                                                                                                                                                                                                                                                                  | `v1..v2`, `...`, a single plain `../`                                                                                       |
| `command-injection`   | all four      | `;`, `\|` or `&&` followed by a shell command with its usual argument, `;id`, `& whoami`, `$(id)` and backtick forms, a program named by its full path, `;{cat,...}`, a lookup or download of a named host (`;nslookup`, `;curl host.tld`), `/dev/tcp/` reverse shells, Windows `type c:\`, `powershell -enc`, `cmd /c`, `${IFS}`, `/bin/sh`, Shellshock `() { :; };`                                                               | a pipe-separated list (`name\|id\|provider`), `&id=5`, `;` in ordinary text, `fish & chips`                                 |
| `ssrf`                | path, query   | cloud metadata addresses and names (`169.254.169.254` also in decimal and hex, `metadata.google.internal`, `100.100.100.200`), `gopher://`, `dict://`, `file:///`, `jar:`, `netdoc:`; an internal host in a `url=`-like parameter, also written as a number, in octal or hex, after `user@`, without a scheme (`//127.0.0.1`), `host.docker.internal`, `kubernetes.default`, or a dotless container name (`pg-main`, `api-service`) | `redirect_uri=http://127.0.0.1:...` (native OAuth callbacks), any referer, a public `url=` such as `my-service.example.com` |
| `jndi`                | all four      | `${jndi:`, the usual ways of hiding it (`${lower:`, `${upper:`, `${::-j}`, nested `${${`), and Text4Shell lookups (`${script:`, `${dns:`, `${url:utf-8:`)                                                                                                                                                                                                                                                                           | `${price}`, `${env:PATH}`, the word "jndi"                                                                                  |
| `template-injection`  | all four      | arithmetic probes (`{{7*7}}`, `${7*7}`, `#{7*7}`, `*{7*7}`, `%{7*7}`, `@(7*7)`, `<%= 7*7`), `__class__.__mro__`, `{{config}}`, `\|attr(`, `{% import os %}`, Java runtime class names, Spring `T(java.lang...)`, OGNL, ERB, Smarty and Velocity forms                                                                                                                                                                               | `{{name}}`, `{{config.name}}`, `{% for %}`, `7*7` without template brackets                                                 |
| `php-wrapper`         | path, query   | `php://filter` / `input` / `stdin`, `phar://`, `expect://`, `zip://`, `rar://`, `glob://`, `data:` in an include-like parameter, `allow_url_include=`, a remote `.php` / `.txt` there, PHP code that runs a command or reads the request                                                                                                                                                                                            | `page=3`, a remote URL that is not a script, `<?php echo $title ?>`                                                         |
| `nosql`               | path, query   | operator keys: `name[$ne]=`, `{"$where": ...}`, `{"$or": ...}`; JavaScript in `$where=`; quote-closing forms such as `' \|\| '1'=='1`                                                                                                                                                                                                                                                                                               | `filter[name]=`, a `$` in a price, OData `$filter`, `$where=price>10`                                                       |
| `crlf`                | path, query   | a decoded line break followed by a sensitive or made-up `X-` header name and `:`, by `HTTP/1.1 200`, or an empty line and then HTML                                                                                                                                                                                                                                                                                                 | multi-line text in a parameter, "X-Men:" in a message body                                                                  |
| `prototype-pollution` | path, query   | `__proto__[`, `__proto__.x`, `__proto__=`, `["__proto__"]`, `constructor[prototype]`, the same keys as nested JSON                                                                                                                                                                                                                                                                                                                  | a page or search about prototypes                                                                                           |
| `known-cve`           | path          | the paths in `known-cve-paths.constants.ts` (table below)                                                                                                                                                                                                                                                                                                                                                                           | paths an application normally serves                                                                                        |

## Weak patterns and severity

Each entry in `evidence.matches` says the family, the part that matched, the pattern, and whether it is `weak` (it also fits
ordinary text). A weak match outside the path is reported but never counts toward `confirmed-threat`.

- Answered with no content (refused at the edge, rate-limited, refused, not found, redirected): `suspicious`.
- Otherwise, two or more counted families: `confirmed-threat`; one: `suspicious`.
- Path traversal in the path, or a system file in the path or query, **served**: kind `attack-served`, `confirmed-threat`. The
  other families do not raise this kind.

## Scanner tag

A user agent of a known tool (sqlmap, Nikto, Nmap, masscan, ZGrab, Nuclei, Gobuster, DirBuster, feroxbuster, ffuf, WPScan,
Acunetix, Nessus, OpenVAS, Netsparker, Censys, Expanse, LeakIX) adds `evidence.scanner`. It never lowers a severity or hides a
finding. A scanner user agent on its own is not a finding.

## Probe families

`evidence.probeFamily: { id, name, cves }` names the probe set; the first matching rule wins.

| id                      | Probe                                    | CVE                                            |
| ----------------------- | ---------------------------------------- | ---------------------------------------------- |
| `phpunit-eval-stdin`    | PHPUnit `eval-stdin.php`                 | CVE-2017-9841                                  |
| `apache-path-traversal` | Apache 2.4.49 `/cgi-bin/.%2e/`           | CVE-2021-41773, CVE-2021-42013                 |
| `laravel-ignition`      | `/_ignition/execute-solution`            | CVE-2021-3129                                  |
| `spring-cloud-gateway`  | `/actuator/gateway/routes`               | CVE-2022-22947                                 |
| `f5-icontrol-rest`      | `/mgmt/tm/util/bash`                     | CVE-2022-1388                                  |
| `gpon-router`           | `/GponForm/diag_Form`                    | CVE-2018-10561, CVE-2018-10562                 |
| `wp-file-manager`       | File Manager `connector.minimal.php`     | CVE-2020-25213                                 |
| `exchange-proxyshell`   | `/autodiscover/autodiscover.json`        | CVE-2021-34473                                 |
| `vite-fs-read`          | `/@fs/`                                  | CVE-2025-30208, CVE-2025-31125, CVE-2025-31486 |
| `env-file-hunt`         | `/.env` and variants                     | none                                           |
| `wordpress`             | `wp-login.php`, `wp-admin`, `xmlrpc.php` | none                                           |
| `spring-actuator`       | `/actuator`                              | none                                           |
| `generic-lfi`           | traversal or a system file               | none                                           |

The tag is attached to a signature finding. A request that only fits a probe family and matches no signature family (a plain
`/.env` or `/wp-login.php`) is **not** a signature finding; a served secret file is still reported by `probe-succeeded`.

To add a probe: add a rule to `probe-family.ts`, or to `known-cve-paths.constants.ts` when a CVE id is certain (that also makes
it a signature), and a line to the table test in `src/watchers/log/detectors/__tests__/attack-signature.detector.spec.ts`. Every pattern must be
linear; the spec times them.

## What this watcher cannot see

**Request bodies are not logged, so an attack sent in a POST body is invisible here.** The same is true of cookies and of every
header except `Referer` and `User-Agent` (a Log4Shell string in `X-Api-Version` is not seen). A match is evidence of what was
asked, not of what your application did with it.

What would close the gap, none of it built: your application reporting rejected input as events, a web application firewall that
logs its verdict, or logging selected headers. Logging whole bodies is not recommended: they carry passwords, tokens and users'
private content.
