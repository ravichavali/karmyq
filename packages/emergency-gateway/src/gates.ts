/**
 * Gateway release gates (Sprint 158). Both stay false until the maintainer authorizes activation after
 * hardware and security acceptance. Changing one is a reviewed code change, never configuration.
 *
 * - Member forwarding: serving member phones and sending their frames to the radio.
 * - Admin setup: binding the admin-only provisioning listener on a chosen local interface.
 *
 * A controlled test build may pass open gates to the gateway's constructor for hardware acceptance on
 * disposable services; the production defaults below never change at run time.
 */
export const GATEWAY_FORWARDING_RELEASE_GATE = false;
export const GATEWAY_ADMIN_SETUP_RELEASE_GATE = false;
