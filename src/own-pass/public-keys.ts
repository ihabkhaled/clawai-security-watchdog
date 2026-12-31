/**
 * Public keys the watchdog verifies own-pass signatures against, by actor.
 *
 * Empty on purpose: a pass is only accepted once the matching public key is added here, so a fresh
 * install refuses every pass instead of trusting a key you never chose. Each entry has an end date at
 * most 180 days ahead, so keys are rotated. To rotate, add the new key beside the old one, deploy,
 * then remove the old one (docs/runbooks/own-work-pass.md).
 *
 * The private keys never leave the signer's machine (`tools/own-pass/own-pass.mjs`); this file only
 * ever holds public halves, so committing a filled-in version is safe. Example entry:
 *
 *   owner: [{ validUntil: 'YYYY-MM-DD', publicKey: '-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----\n' }],
 */
import type { OwnPassPublicKeys } from './own-pass.types';

export const OWN_PASS_PUBLIC_KEYS: OwnPassPublicKeys = {};
