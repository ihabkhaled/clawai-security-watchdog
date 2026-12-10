import { KNOWN_CVE_PATHS } from './known-cve-paths.constants';
import type { RequestPart, SignatureFamily } from './signature.types';

/*
 * Every pattern reads lower-cased text and must stay linear: bound each repetition and never nest
 * one inside another. The spec times all of them against hostile input.
 */

const EVERY_PART: readonly RequestPart[] = ['path', 'query', 'referer', 'userAgent'];
/** A referer or user agent that names an internal address or an object key is not a request for it. */
const TARGET_ONLY: readonly RequestPart[] = ['path', 'query'];

/** A request that names one of these asks for a file of the server itself. */
export const SYSTEM_FILE_PATTERNS: readonly RegExp[] = [
  /\betc\/passwd\b/,
  /\betc\/shadow\b/,
  /\bproc\/self\/environ\b/,
  /\bwin\.ini\b/,
  /\/@fs\//,
];

export const SIGNATURE_FAMILIES: readonly SignatureFamily[] = [
  {
    category: 'sqli',
    name: 'SQL-injection',
    parts: EVERY_PART,
    patterns: [
      /\bunion\b[\s\S]{0,40}\bselect\b/,
      /\bor\b\s{1,10}['"]?1['"]?\s{0,10}=\s{0,10}['"]?1/,
      /\bsleep\(\s{0,10}\d{1,10}\s{0,10}\)/,
      /'\s{0,10}(?:or|and)\s{0,10}'?1'?\s{0,10}=\s{0,10}'?1/,
      /;\s{0,10}drop\s{1,10}table/,
      /\bbenchmark\(/,
      /\bxp_cmdshell\b/,
    ],
    // "select a plan from the list" is English, so `select ... from` needs something SQL around it. The
    // spacing after `select` leaves a slug like /select-a-model-from-the-list alone.
    weakPatterns: [
      // `*` or a column list.
      // eslint-disable-next-line security/detect-unsafe-regex -- every repetition is bounded; the spec times it.
      /\bselect(?=[\s(*/])\s{0,10}(?:\*|[\w.]{1,40}(?:\s{0,5},\s{0,5}[\w.]{1,40}){1,10})\s{0,10}\bfrom\b/,
      // A comment, a quote, a function call or a server variable before `from`.
      /\bselect(?=[\s(*/])[\s\S]{0,40}?(?:\/\*|@@|\w\(|['"])[\s\S]{0,40}?\bfrom\b/,
      // What follows the table name: a clause, a terminator or a comment. An apostrophe inside a word is not one.
      /\bselect(?=[\s(*/])[\s\S]{0,40}?\bfrom\b(?:\s{0,10}(?:\/\*|\()|\s{1,10}[\w.`]{1,60}(?:\s{0,10}(?:;|--|\)|['"](?![a-z]))|\s{1,10}(?:where\b|union\b|limit\s{1,5}\d|(?:order|group)\s{1,5}by\b)))/,
      // The database's own tables.
      /\bselect(?=[\s(*/])[\s\S]{0,80}?\bfrom\s{1,10}(?:information_schema|pg_catalog|pg_shadow|pg_user|sqlite_master|mysql\.|sys\.)/,
      // Something closed or opened right before it.
      /[('";]\s{0,10}select(?=[\s(*/])[\s\S]{0,40}?\bfrom\b/,
    ],
  },
  {
    category: 'xss',
    name: 'XSS',
    parts: EVERY_PART,
    patterns: [/<script\b/, /<img\b[^<>]{0,200}onerror/],
    weakPatterns: [/javascript:/, /\bon(?:error|load|mouseover)\s{0,10}=/, /document\.cookie/],
  },
  {
    category: 'path-traversal',
    name: 'Path-traversal',
    parts: EVERY_PART,
    patterns: [
      // Two or more `../`, next to each other or with names between them.
      /\.\.\/[!-~]{0,80}?\.\.\//,
      // One `../` aimed at something worth stealing.
      /\.\.\/(?:\.(?:env|git|ssh|aws|kube|docker|npmrc|htaccess|htpasswd|bash_history)\b|(?:etc|proc|root|windows|winnt)\/|(?:boot\.ini|web\.config|wp-config|id_rsa)\b)/,
      // Encoded twice, or with the dots encoded: nothing ordinary writes it that way.
      /\.\.%(?:25){1,2}(?:2f|5c)/,
      /%(?:25){0,2}2e%(?:25){0,2}2e(?:\/|%(?:25){0,2}(?:2f|5c))/,
      /%c0%a[ef]|%c1%9c/,
      ...SYSTEM_FILE_PATTERNS,
    ],
    // A single `..%2f` is how a browser sends a search for "../docs", so it counts only in the path.
    pathPatterns: [/\.\.%(?:2f|5c)/],
  },
  {
    category: 'command-injection',
    name: 'Command-injection',
    parts: EVERY_PART,
    patterns: [
      /(?:;|\||&&)\s{0,5}(?:cat\s{1,5}\/|whoami\b|uname\s{1,5}-|(?:wget|curl)\s{1,5}(?:-|https?:)|nc\s{1,5}-|(?:ba)?sh\s{1,5}-[ci]|rm\s{1,5}-[rf]|ping\s{1,5}-[cn]|chmod\s{1,5}[0-7+])/,
      // `;id` only: a pipe-separated field list (`name|id|provider`) is ordinary.
      /;\s{0,5}id\s{0,5}(?:;|\||&|$)/,
      /(?:\$\(|`)\s{0,5}(?:id|whoami|uname|cat|wget|curl|sleep|ping)\b[^)`]{0,80}(?:\)|`)/,
      /\$\{ifs\}|\$ifs\$/,
      /\/bin\/(?:ba|da|z)?sh\b/,
      // Shellshock.
      /\(\)\s{0,3}\{\s{0,3}:\s{0,3};\s{0,3}\}\s{0,3};/,
    ],
  },
  {
    category: 'ssrf',
    name: 'SSRF',
    parts: TARGET_ONLY,
    patterns: [
      // Cloud metadata services, including the decimal and hex spellings of 169.254.169.254.
      /\b169\.254\.169\.254\b|\b169\.254\.170\.2\b|\b100\.100\.100\.200\b|fd00:ec2::254/,
      /metadata\.google\.internal|\/latest\/meta-data\b|\/computemetadata\/v1/,
      /:\/\/(?:2852039166|0xa9fea9fe)\b/,
      /\b(?:gopher|dict):\/\//,
      /\bfile:\/\/\//,
      // An internal host, only in a parameter that names something to fetch. OAuth `redirect_uri` is not one.
      /[?&](?:url|uri|src|source|target|dest|proxy|fetch|image|img|link|feed|host|load)=(?:https?|ftp):\/\/(?:localhost\b|127\.|0\.0\.0\.0|\[::|10\.\d|192\.168\.)/,
    ],
  },
  {
    category: 'jndi',
    name: 'JNDI/Log4Shell',
    parts: EVERY_PART,
    patterns: [
      /\$\{\s{0,5}jndi\s{0,5}:/,
      // The usual ways of hiding the word `jndi`.
      /\$\{\s{0,5}(?:lower|upper)\s{0,5}:/,
      /\$\{[^{}$]{0,20}:-[a-z$:/]/,
      /\$\{\$\{/,
    ],
  },
  {
    category: 'template-injection',
    name: 'Template-injection',
    parts: EVERY_PART,
    patterns: [
      /(?:\{\{|\$\{|#\{|<%=)\s{0,5}\d{1,6}\s{0,5}\*\s{0,5}'?\d{1,6}/,
      /\{\{[^{}]{0,80}(?:__class__|__globals__|__builtins__|constructor\.constructor|request\.application|self\._)/,
      /__class__\.__(?:mro|base|bases|subclasses)__/,
      /freemarker\.template\.utility|java\.lang\.runtime/,
    ],
  },
  {
    category: 'php-wrapper',
    name: 'PHP wrapper/remote-include',
    parts: TARGET_ONLY,
    patterns: [
      /\bphp:\/\/(?:filter|input|fd|memory|temp)/,
      /\b(?:phar|expect|zlib|compress\.zlib|ssh2\.[a-z]{1,10}):\/\//,
      /\bdata:\/\/text\/plain/,
      /\b(?:allow_url_include|auto_prepend_file)\s{0,5}=/,
      // A parameter that PHP code includes, pointed at a remote script.
      /[?&](?:include|inc|file|page|template|require|module)=(?:https?|ftp):\/\/[^&\s]{1,200}\.(?:php|txt|phtml)\b/,
    ],
  },
  {
    category: 'nosql',
    name: 'NoSQL-injection',
    parts: TARGET_ONLY,
    patterns: [
      /\[\$(?:ne|eq|gt|gte|lt|lte|in|nin|regex|where|exists|or|and|not)\]/,
      /[{,]\s{0,5}["']?\$(?:ne|gt|gte|lt|nin|regex|where|exists)["']?\s{0,5}:/,
    ],
  },
  {
    category: 'crlf',
    name: 'CRLF/header-injection',
    parts: TARGET_ONLY,
    patterns: [
      /[\r\n]\s{0,5}(?:set-cookie|location|content-length|content-type|transfer-encoding|refresh|x-forwarded-[a-z]{1,10})\s{0,3}:/,
      /[\r\n]\s{0,5}http\/1\.[01]\s{1,3}\d{3}/,
    ],
  },
  {
    category: 'prototype-pollution',
    name: 'Prototype-pollution',
    parts: TARGET_ONLY,
    patterns: [
      /__proto__\s{0,3}(?:\[|\]|\.[a-z_$]|=|["']\s{0,3}:)/,
      /\bconstructor(?:\]\[|\[|\.)["']?prototype\b/,
    ],
  },
  {
    category: 'known-cve',
    name: 'Known-CVE path',
    parts: ['path'],
    patterns: KNOWN_CVE_PATHS.map((entry) => entry.pattern),
  },
];
