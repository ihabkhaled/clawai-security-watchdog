/**
 * The `$watchdog_scanner_probe` map of `deploy/nginx/security-watchdog-http.conf`, which nginx answers with its own 404.
 * `__tests__/scanner-probe.spec.ts` reads the nginx file and fails when the two differ, so change
 * nginx first and then this list.
 */
export const SCANNER_PROBE_PATTERNS: readonly string[] = [
  String.raw`^[^?]*(?:\.\.|%2e%2e|%252e)(?:/|%2f|%5c|%252f)`,
  String.raw`\?.*(?:\.\./|%2e%2e(?:/|%2f|%5c)|%252e)`,
  String.raw`^[^?]*/(?:\.|%2e)(?!well-known(?:/|\?|$))`,
  String.raw`^[^?]*(?:\.(?:php[0-9]?|phtml|asp|aspx|jsp|jspx|cgi)(?:/|\?|$)|/(?:wp-admin|wp-login|wp-content|wp-includes|wp-json|xmlrpc|phpmyadmin|actuator|cgi-bin|server-status|server-info|vendor/phpunit|@id/__vite|@fs/|boaform|HNAP1)|/pma(?:/|\?|$))`,
  String.raw`^/(?!api/|_next/)[^?]*\.(?:sql|sqlite3?|db|bak|backup|old|orig|swp|save|log|ini|conf|cfg|toml|ya?ml|pem|key|p12|pfx|tar|tgz|zip|rar|7z|tar\.gz|sql\.gz)(?:\?|$)`,
  String.raw`^/(?!api/|_next/)(?:[^?]*/)?(?:docker-compose[^/?]*|dockerfile|package(?:-lock)?\.json|composer\.(?:json|lock)|yarn\.lock|pnpm-lock\.yaml|tsconfig[^/?]*\.json|appsettings[^/?]*\.json|config\.json|credentials\.json|secrets?\.json|serviceaccount[^/?]*\.json|firebase\.json|web\.config|crossdomain\.xml|swagger[^/?]*\.(?:json|ya?ml)|swagger-ui[^?]*|swagger-resources|openapi\.(?:json|ya?ml)|v2/api-docs|phpinfo[^/?]*)(?:\?|$|/)`,
];

/** nginx matches at most this much of a request line before refusing it outright. */
export const SCANNER_PROBE_MAX_LENGTH = 8_192;
