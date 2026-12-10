/** Distinct paths an alert lists. */
export const CAMPAIGN_MAX_PATHS = 20;
/** Addresses the API and emails show. */
export const CAMPAIGN_MAX_SOURCES_SHOWN = 20;
/**
 * Addresses one campaign remembers. A full campaign takes no new address (the next one starts another
 * campaign), so every counted request's address is on its campaign and a re-read is recognised.
 */
export const CAMPAIGN_MAX_SOURCES = 1_000;
/** Campaigns of one family that can be open around one moment for one address or path. */
export const CAMPAIGN_CANDIDATE_LIMIT = 20;
export const CAMPAIGN_MAX_LABEL = 100;
