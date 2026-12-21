/**
 * Mobile release gates for community emergency radio mode (Sprint 158). Both stay false until the
 * maintainer authorizes activation after hardware and security acceptance. Changing one is a reviewed
 * code change, never configuration or a community setting.
 *
 * - transmit: constructing the BLE manager, scanning, pairing, requesting Bluetooth or local-network
 *   permission and sending, by either transport. Also needs a current backend-signed transmit lease.
 * - adminSetup: the admin-only local gateway provisioning flow and its local-network prompt.
 *
 * Online preparation (device keys, consent, enrollment) works while both are false.
 */
export const EMERGENCY_TRANSMIT_RELEASE_GATE = false;
export const EMERGENCY_ADMIN_SETUP_RELEASE_GATE = false;

export interface EmergencyGates {
  transmit: boolean;
  adminSetup: boolean;
}

/** The production gates. Tests and controlled hardware builds pass their own object instead. */
export const RELEASE_GATES: EmergencyGates = Object.freeze({
  transmit: EMERGENCY_TRANSMIT_RELEASE_GATE,
  adminSetup: EMERGENCY_ADMIN_SETUP_RELEASE_GATE,
});

/** A transmit lease is usable only when the gate is open and the lease is current. */
export function canTransmit(
  gates: EmergencyGates,
  lease: { expiresAt: number } | null,
  now: number,
): boolean {
  return gates.transmit && lease !== null && lease.expiresAt > now;
}
