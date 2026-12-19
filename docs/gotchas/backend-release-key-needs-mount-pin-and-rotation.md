# Backend release key needs mount, pin and rotation

The emergency backend gate cannot sign an offline transmit lease without a protected release-signing key. Load it from a restricted file named by `EMERGENCY_RELEASE_SIGNING_KEY_FILE`, outside the community-key database and logs. A missing or malformed key must issue no lease and fail activation readiness; while the gate is closed, service startup may continue. Tests use generated ephemeral keys.

Clients pin the public key from authenticated HTTPS during online enrollment. An unexpected key change fails closed. A planned rotation carries an old-key-signed transition and requires clients and gateways to update their pins online; offline devices may still accept old leases until expiry. Any future deploy/activation request must disclose the secret-file mount and rotation procedure separately from the database migration effect.
