# Backend release key needs mount, pin and rotation

The emergency backend gate cannot sign an offline transmit lease without a protected release-signing key. Read it from the fixed, read-only service mount `/run/secrets/karmyq-emergency-release-signing-key`, outside the community-key database and logs; do not let an environment variable choose the path. A missing or malformed key must issue no lease and fail activation readiness; while the gate is closed, service startup may continue. Tests inject generated ephemeral keys.

Clients pin the public key from authenticated HTTPS during online enrollment. An unexpected key change fails closed. A planned rotation carries an old-key-signed transition and requires clients and gateways to update their pins online; offline devices may still accept old leases until expiry. Any future deploy/activation request must disclose the secret-file mount and rotation procedure separately from the database migration effect.
