# Portable radio crypto needs Hermes proof

`apps/mobile` Jest runs in Node. A shared packet module can pass Node, service and mobile Jest tests while importing `node:crypto`, using `Buffer`, or assuming a Node random source; Hermes lacks those globals. Keep the portable emergency packet core free of Node-only imports and globals. Inject cryptography and randomness from reviewed native and gateway adapters, and check both the source dependency graph and an actual Android/iOS Hermes bundle or native build before claiming mobile portability.

The Sprint 158 release gate stays false if a native build is not available. A Node Jest pass is software evidence only, not a phone build or BLE proof.
