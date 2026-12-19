# Offline send needs a local authorization proof

An online backend flag cannot be queried during a direct BLE outage. Sprint 158 separates online enrollment from a signed transmit lease: the backend issues no lease while its release gate is false; after activation, it signs a short-lived lease bound to community, member device and epoch. The mobile client verifies the pinned backend signing key and requires a current lease before either offline transport; the gateway validates it independently and keeps its own local gate.

A backend shutdown cannot remotely recall a lease already cached by an offline phone. Bound the lease by the member credential's 30-day maximum and state this residual risk in the ADR and guide. A missing, expired, wrong-device or wrong-epoch lease must fail closed. Prove the lease and credential fit the current radio payload; otherwise stop and replan the packet format.
