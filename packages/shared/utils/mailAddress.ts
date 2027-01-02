/**
 * Every demo and simulated person lives at this address (services/simulation-service/src/db-user-loader.ts), and the
 * demo guide publishes their shared password. So anyone can sign in as one, and nobody reads mail sent to one.
 */
export function isSimulatedAddress(address: string): boolean {
  return /@test\.karmyq\.com\s*$/i.test(address);
}

/** Names that can never receive mail (RFC 2606, RFC 6761), and `deleted.invalid`, which a deleted account keeps. */
const NOBODY_THERE = /@(?:[^@]+\.)?(?:invalid|test|example|localhost|example\.(?:com|net|org))\s*$/i;

/** The one list of addresses that Karmyq never writes to. The sender asks it, so no producer can forget it. */
export function neverWriteTo(address: string): boolean {
  return isSimulatedAddress(address) || NOBODY_THERE.test(address);
}
