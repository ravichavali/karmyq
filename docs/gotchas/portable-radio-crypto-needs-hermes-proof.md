# Portable radio crypto needs Hermes proof

`apps/mobile` Jest runs in Node. A shared packet module can pass Node, service and mobile Jest tests while importing `node:crypto`, using `Buffer`, or assuming a Node random source; Hermes lacks those globals. Keep the portable emergency packet core free of Node-only imports and globals. Inject cryptography and randomness from reviewed native and gateway adapters, and check both the source dependency graph and an actual Android/iOS Hermes bundle or native build before claiming mobile portability.

The source gate must also reject WebCrypto globals (`globalThis.crypto`, `crypto.subtle`): Hermes has no guaranteed compatible `subtle` implementation. A non-exported native key constrains the algorithm as well. Apple Secure Enclave supports P-256, so Sprint 158 treats P-256 as provisional and requires a common iOS/Android native-key spike before dependency approval; raw fixed-length signatures and compressed public keys then feed the measured radio byte budget.

The Sprint 158 release gate stays false if a native build is not available. A Node Jest pass is software evidence only, not a phone build or BLE proof.
