/**
 * The compose services this watcher expects are yours, so there is no built-in list. Set
 * `WATCHDOG_EXTRA_KNOWN_CONTAINERS` to turn the unknown-container check on, and
 * `WATCHDOG_BACKEND_CONTAINERS` to turn on the root-user and image-origin checks for the services
 * you build yourself. While a list is empty its check is idle.
 */
export const DEFAULT_KNOWN_COMPOSE_SERVICES: readonly string[] = [];

/** Services you build yourself: the root-process and unexpected-image checks apply only to them. */
export const DEFAULT_BACKEND_COMPOSE_SERVICES: readonly string[] = [];

/** Services that are meant to run as root. */
export const DEFAULT_ROOT_ALLOWED_COMPOSE_SERVICES: readonly string[] = [];
