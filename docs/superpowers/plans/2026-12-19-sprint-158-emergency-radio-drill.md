# Community emergency radio foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.

**Goal:** Put a gated community emergency mode in the member app with signed short messages over direct BLE radios or one-radio local gateways, while keeping activation blocked until hardware and security acceptance.

**Architecture:** Community-service owns disabled-by-default policy and online provisioning; a shared packet core verifies offline credentials. Mobile uses that core through direct radio and local-gateway adapters, and a private local gateway process forwards the same envelope to a Meshtastic radio. Sprint 157's generated-identity HTTP drill remains separate and excluded from release.

**Tech Stack:** the canonical stack in `claude.md` → *System Architecture*. Do not copy version pins from this plan into manifests.

**Base and release:** start from the existing `feature/sprint-158-emergency-radio-drill` branch, whose first parent is post-merge `8fc50435bf11420d9188e7626e2e7f1657a4cc3c`, not stale local master. Master was `85fe6671` at v11.132.0 on 2026-12-19. The maintainer chose v11.133.0; derive the actual next version from live master before the root manifest/lock edit. The Sprint 157 records on this branch must ride with the first PR. Never push docs-only commits to master.

**Stop rules:** Before any manifest or lockfile edit, show the exact dependency versions, Expo/React Native and Meshtastic compatibility proof, license/provenance and expected lock delta to the maintainer and obtain approval. If direct BLE or gateway protocol support cannot be proved, stop and replan. Do not open the release gate, operate on demo data, merge or deploy without the maintainer's own word. Hardware checks without devices are **not run**, not passed.

## File Map

### New files to create

| File | Responsibility |
|---|---|
| `infrastructure/postgres/migrations/20261219-emergency-radio-policy.sql` (proposed name) | Add disabled policy, rotation flag, admin-key, consent and member-enrollment tables |
| `packages/shared/src/emergency/*` and `src/emergency/__tests__/*` | Portable envelope, status, signature/credential and blocking red-first checks; shared Jest does not select `tests/tdd/` |
| `packages/emergency-gateway/package.json`, `src/*`, `tests/*` | Private local one-radio gateway with fake radio and LAN adapters; no deploy target |
| `services/community-service/src/routes/emergency.ts`, `src/services/emergency*.ts` | Online policy, admin-key and enrollment routes with live membership checks |
| `apps/mobile/features/emergency-radio/*`, `apps/mobile/app/emergency/*` | Admin-device provisioning, member enrollment, throwing durable outbox, gated UI, direct BLE and gateway adapters |
| Changed-workspace `tests/tdd/sprint-158-*.test.ts` then `tests/regression/` | Red-first behavior checks promoted manually into blocking tiers |
| `tests/integration/sprint-158-emergency-policy.integration.test.ts` | Disposable-DB migration/reapply, policy and cross-community denial contract |
| `docs/guides/iphone-emergency-drill.md`, `docs/guides/emergency-radio-hardware.md`, `docs/guides/emergency-radio.md` | Private iOS/equipment instructions and public gated member guide |
| `docs/adr/ADR-{live-next}-emergency-radio-policy.md` and link file | Community emergency policy/transport decision; number checked at authoring time |

### Existing files to modify

| File | Change |
|---|---|
| `infrastructure/postgres/init.sql` | Regenerate from migration, never hand-edit |
| `services/community-service/src/index.ts`, `routes/communities.ts`, `routes/members.ts`, `database/governanceDb.ts`, `services/fissionService.ts`, `services/fusionService.ts`, `CONTEXT.md`, `services/registry.json` | Register routes; reconcile every live member/admin/community lifecycle writer; document ownership |
| `packages/shared/package.json`, `CONTEXT.md`, `packages/claude.md` | Declare portable export and new private gateway workspace |
| `apps/mobile/package.json`, `app.json`, `app/(tabs)/profile.tsx`, `claude.md`, `README.md` | Approved dependencies, release permission declarations and gated Settings/provisioning flow |
| `apps/mobile/tests/regression/emergency-drill-release.test.ts`, ADR-113 and its `.realizes.json` | Keep synthetic drill out of both release bundles; distinguish inert production BLE code while preserving ADR-113's Android drill title |
| `docs/guides/android-emergency-drill.md`, `docs/adr/README.md`, `scripts/lib/doc-routes.js`, `tests/regression/sprint-151-adr-nav.test.ts`, landing outputs | Guides and ADR navigation generated from source; consult `docs/adr/nav-groups.json` |
| `.github/workflows/ci.yml`, `.github/dependabot.yml`, `tests/regression/sprint-122-ci-type-check-gate.test.ts`, `sprint-122-jest-toolchain-gate.test.ts`, `sprint-123-license-consistency-gate.test.ts` | Add gateway to pinned CI/Jest/license rosters; add any approved Expo-family package to the SDK ignore list and verify with the existing Expo alignment gate |
| `tests/regression/reputation-disclosure-gate.test.ts`, `tests/fixtures/reputation-disclosure-inventory.json`, shared person-field allowlists if needed | Classify emergency people-bearing GETs before exposure |
| `package.json`, `package-lock.json`, `.claude/handoff/CURRENT_HANDOFF.md` | Live-master release version, approved dependencies, execution state |

## ⚠️ Critical Implementation Notes (read before Task 2)

1. Member emergency mode is off by default, and mobile-build, backend lease-issuance and gateway-local release gates stay false until the maintainer authorizes activation after hardware and security acceptance. A Settings row or merged code is not an emergency-readiness claim. Tests use generated identities only; no demo data operation is authorized.
2. Admin-device and member-key clients must make online provisioning possible while transmission stays gated: generate and protect keys, prove possession and consent, wrap each channel key, and deliver a pinned signed admin-key bundle with the member credential. A single Meshtastic radio supports one active client; the shared path needs a powered local gateway plus local Wi-Fi, not just one admin radio.
3. Use three fixed statuses and optional manually selected coarse location. No free text, automatic GPS, names, phone numbers or precise coordinates. Require current signed membership, an unexpired backend-signed transmit lease, explicit region and a non-default private channel; reject stale credentials or leases, wrong epoch, forged messages and oversize packets before send or display. A lease cannot be remotely recalled during an outage.
4. A BLE write, gateway acceptance or local radio ACK is not peer receipt. Use a production throwing durable store and persist before acknowledging; keep radio handoff, peer receipt and server sync separate and idempotent across retries. Never silently fall back between direct BLE, gateway and HTTP simulation.
5. Keep Sprint 157's synthetic drill and fixture out of Android and iOS release bundles. A production native BLE module is distinct from that drill and remains inert behind the release gate. Prove the boundary with module-list positive controls and native artifact checks; a navigation guard or marker absence alone is insufficient.
6. Before the first repository manifest or lockfile edit, obtain the maintainer's approval of exact dependency versions and lock impact after a disposable scratch-copy spike. Mark missing native proof as not run and ask whether partial evidence is acceptable; if either transport cannot be supported, stop and replan. After approval, edit manifests and splice the lockfile, then run strict `npm ci`.
7. Schema and API work begins with live auth/community ownership and migration conventions. No legacy community becomes enabled; membership loss requires admin-device rotation and fails closed until it happens. Put DB migration proof in root integration, static checks in the service tier, and every new workspace in the pinned CI, Jest and license rosters. New tests and gates name a bad input and a positive path; `.npmrc` disables lifecycle scripts.
8. Derive the chosen v11.133.0 bump from live master before editing root manifest and lock version fields. Recheck the next ADR number against master and open PRs when used; no number is reserved. Merge, deploy, activation and demo data operations need the maintainer's own word.
9. Configure and verify each paired radio's lawful region, private channel and epoch key; the key remains on the node and physical access is a residual exposure. Release builds declare approved BLE/local-network permissions and store disclosures now, but production pairing, scanning and sending stay gated off.
10. No new people-bearing emergency GET escapes the shared person-field allowlist. A new native/shared crypto module must also prove Hermes compatibility without Node-only globals; a Node Jest pass is not that proof.

## Task 1: Confirm base, prove feasibility and add disabled schema

**Goal:** Establish the first implementable data boundary without enabling a legacy community.

**Files:** Create `infrastructure/postgres/migrations/20261219-emergency-radio-policy.sql`, community-service `tests/tdd/sprint-158-emergency-schema.test.ts` (then promote to regression), and root `tests/integration/sprint-158-emergency-policy.integration.test.ts`; regenerate `infrastructure/postgres/init.sql`.

**Acceptance:** Re-fetch origin, confirm the post-merge records and current master/version, read local context and gotchas, and run `npm run kg -- impact` once for the planned paths. Perform the dependency/protocol spike in a disposable scratch copy outside this repository branch: inspect peer ranges and provenance, native secure-key custody, mobile TLS certificate pinning, Android/iOS JS export and native prebuild config, and prove the signed packet plus member credential and backend transmit lease fit the selected current Meshtastic payload ceiling. Use the maintainer's Mac/Xcode for an early scratch native build if available. Record each unavailable proof as not run; no scratch package or generated file enters this PR. Stop if either transport, packet budget or required key/TLS boundary lacks a credible supported path. Write red static migration and root disposable-DB tests before migration code. The service test checks guarded DDL, disabled defaults, no existing-row update and no top-level transaction/lock; promote it manually to regression. The root integration test proves legacy communities stay off and a second migration apply changes nothing. Follow the migration-applier transaction convention and regenerate `init.sql`; require distinct admin device IDs and `ON DELETE CASCADE` for community cleanup. No demo database is touched.

**Red case:** The migration text enables a legacy community or wraps itself in a conflicting transaction; a disposable-DB reapply changes rows/objects unexpectedly.

**Verification:** `git rev-parse HEAD`; `git rev-parse origin/master`; named community-service static test and promotion; root `tests/integration/sprint-158-emergency-policy.integration.test.ts` on a disposable DB; `npm run type-check --workspace=services/community-service` and `npm run type-check --workspace=tests`. Record unavailable DB or native checks as not run under Setup.

## Task 2: Resolve dependencies and establish blocking test tiers

**Goal:** Make the direct BLE, protocol, crypto and gateway packages reproducible before implementing transports.

**Files:** Modify only after approval: `apps/mobile/package.json`, `apps/mobile/app.json`, `packages/shared/package.json`, `package-lock.json`; create `packages/emergency-gateway/package.json`, its Jest config, unit/regression/TDD scripts and first `tests/tdd/` file; update `.github/workflows/ci.yml`, `tests/regression/sprint-122-ci-type-check-gate.test.ts`, `tests/regression/sprint-122-jest-toolchain-gate.test.ts`, `tests/regression/sprint-123-license-consistency-gate.test.ts`, and `.github/dependabot.yml` if an Expo-family package is added.

**Acceptance:** Ask the maintainer who holds the dependency lane. Show exact versions, peer ranges, protocol packaging, license/provenance, parsed lock delta and the scratch spike's actual native/JS/prebuild evidence; ask before the **first repository** manifest or lock edit. If native builds are not run, request an explicit maintainer choice to proceed on partial proof or stop. After approval, edit manifests and splice the lockfile surgically, then prove with strict `npm ci`; never run `npm install --workspace`. No workspace imports an undeclared package. The private gateway declares `AGPL-3.0-or-later`, a real `type-check`, `test` = unit plus regression and separate `test:tdd`; committed red tests do not run in root `npm test`. Add it to CI's type-check roster, both Jest/ts-jest exact rosters and the license gate's manifest count (20 to 21 on the checked base; recount live) in the same task. Prove each gate fails when the new workspace is missing. Add any selected Expo-family package to Dependabot's SDK ignore list. Mobile red tests remain uncommitted until green; `.npmrc` disables automatic promotion, and the `packages/` gateway needs manual promotion.

**Red case:** A gateway manifest is missing its license or any pinned roster and the gate stays green; a red gateway regression is skipped by root `npm test`; or the approved native module fails the actual build when a toolchain is available.

**Verification:** `npm ci --engine-strict`; gateway and mobile Jest `--listTests` through their actual configs; named CI type-check, Jest-toolchain, license and Expo-alignment gates; record scratch/native build evidence or the maintainer's partial-proof decision.

## Task 3: Define and verify the shared offline envelope

**Goal:** Give both transports one authenticated, bounded message contract.

**Files:** Create `packages/shared/src/emergency/*` and red tests under `packages/shared/src/emergency/__tests__/`; modify `packages/shared/package.json` exports/typesVersions and root test mapping if needed.

**Acceptance:** Write red tests before code in the source `__tests__` folder that shared Jest actually selects; keep them uncommitted until green because this workspace has no TDD promotion. Verify `--listTests` includes the suite and a forged generated packet makes it fail. Encode/decode fixed statuses, optional manual coarse-location code, stable ID, community/epoch, member credential, signature, expiry, pinned signed admin-key bundle, backend-signed transmit lease and dedup key. Reject unknown fields, public/default channel, wrong region or epoch, stale membership/lease and malformed/oversize packets. A valid generated test packet passes. Public exports resolve in Node, service tests and mobile Jest. Inject crypto/RNG adapters; a source gate rejects Node `crypto`, `Buffer` and `node:*` in the portable core, and a native Hermes bundle/build proof follows in Task 10. No server-readable community key or real identity enters tests.

**Red case:** A forged or expired generated packet, or a packet lacking a current backend-signed transmit lease, is displayed or forwarded as a valid member check-in.

**Verification:** `npm test --workspace=packages/shared -- --listTests`; `npm test --workspace=packages/shared -- --runInBand`; `npm run type-check --workspace=packages/shared`; run the named red/green suite uncached.

## Task 4: Implement online policy and provisioning

**Goal:** Let live admins prepare a community while preventing unauthorized enrollment and activation.

**Files:** Create `services/community-service/src/routes/emergency.ts`, service helpers and `tests/tdd/sprint-158-emergency-policy.test.ts`; modify route mount, live member/admin/community lifecycle writers and migration if live schema review requires; update the people-data gate and inventory for any people-bearing GET.

**Acceptance:** Mocked-pool unit tests precede handlers; Task 12's root integration holds the real-DB proof. Policy starts false. Register two distinct live admin users, device IDs and public keys with proof of possession; one user with two keys or one device ID with two keys does not satisfy enablement. Member consent/public signing and encryption keys are persisted before admin approval; the server verifies the member consent signature, admin signature, bounded credential, signed admin-key bundle and opaque key envelope. A live admin may configure region/locations, then enable policy only after prerequisites. Member GETs return counts and caller-own readiness/enrollment; any people-bearing admin view gets the shared allowlist/inventory binding and is caught by the expanded emergency root in the people-data gate. Search all `communities.members` and community-status writers: leave, remove, role change, archive, split and fusion revoke affected enrollment/admin keys, mark `rotation_required` and fail closed until a live admin device rotates epoch/key and redistributes envelopes; new communities start disabled. The social-graph invitation acceptance writer can join/reactivate a member but must never auto-enroll or grant a key; generated demo/seed writers are not operated on. A database backstop covers future writers. Server never stores plaintext channel or member/admin-device private signing keys. The backend gate stays false independent of stored policy and issues no signed transmit lease while false. When later authorized, the lease endpoint requires live membership, current enrollment, policy and epoch, binds community/device/expiry no later than the 30-day credential, and signs with a protected backend release key whose public key the client pins. A closed gate cannot recall an issued lease during an outage. SQL predicates enforce community isolation because the service DB role bypasses RLS (`infrastructure/claude.md:76-79`).

**Red case:** A non-admin, non-member or foreign member reads an envelope or enables policy; one person/device masquerades as two recovery admins; an unconsented, missing or stale credential activates the mode; a false backend gate issues a transmit lease; or a removed member leaves effective mode available without rotation.

**Verification:** named community-service mocked-pool tests and manual regression promotion; people-data gate with a known bad emergency GET; `npm run type-check --workspace=services/community-service`; root DB proof in Task 12.

## Task 5: Build mobile admin-device and member enrollment clients

**Goal:** Make the online provisioning API usable from real Android and iPhone clients before any radio transport can send.

**Files:** Create `apps/mobile/features/emergency-radio/provisioning/*`, native secure-key adapters, API client and tests; add admin/member enrollment screens under `apps/mobile/app/emergency/*`; extend `apps/mobile/app/(tabs)/profile.tsx` with a gated preparation entry.

**Acceptance:** Each of two different live admins designates their own device, generates a non-exported signing key, proves possession, pins/distributes the signed epoch admin-key bundle, approves a consenting member and wraps that epoch's channel key to the member encryption public key. A member explicitly consents, generates separate signing/encryption keys, signs the consent request, fetches only its own envelope/credential/bundle and stores them securely. Client-produced payloads drive Task 4's API contract tests, not hand-built bytes. Re-enrollment revokes the former device; stale or missing bundle/consent/credential fails closed. Online preparation works with the transmit gate false, but the backend issues no transmit lease and scanning, gateway pairing and sending do not start. Once authorized, the client fetches the lease, pins/verifies the backend release-signing public key and requires a current community/device/epoch match before either offline transport. The client never displays or logs plaintext channel keys.

**Red case:** A hand-built server fixture is the only successful enrollment path, a second user can read the envelope, a member without consent receives a usable credential, or a gated client begins radio discovery without a transmit lease.

**Verification:** named mobile provisioning and service contract suites with client-produced generated identities; mobile type-check; native secure-key proof on available Android/iOS toolchains or an explicit not-run record.

## Task 6: Add direct Android and iOS BLE transport

**Goal:** Connect a pre-enrolled member to one explicitly selected radio without claiming delivery from a local ACK.

**Files:** Create `apps/mobile/features/emergency-radio/ble/*` and named mobile regression tests; modify `apps/mobile/app.json` with the approved BLE permission plugin/config and release disclosure text from Task 2.

**Acceptance:** A fake BLE adapter first drives discovery, permission denial, selection, reconnect, send and receive red cases. The real adapter uses the approved supported library and current Meshtastic framing; no improvised protocol. No scan, pairing or connection happens while the mobile-build gate is false or the signed transmit lease is absent/stale. The enrolled member device unwraps its channel key only in protected memory to configure and read back each node's lawful region, private channel and current epoch key before send; reject public/default or mismatched configuration. Never log or show the channel key. Approved BLE permissions are declared in release builds but not requested while gated off. Android and iOS compile/build on available toolchains; without phones or radios, live BLE exchange and radio readback remain not run.

**Red case:** A BLE write or node ACK marks a message peer-received, a disabled mode starts scanning, or a radio with the wrong region/default channel sends a packet.

**Verification:** named mobile BLE/config regression suite and `npm run type-check --workspace=apps/mobile`; available Android/iOS development build and manifest inspection, with exact not-run evidence for absent hardware/toolchains.

## Task 7: Add the one-radio local gateway

**Goal:** Serve nearby phones over a paired local Wi-Fi path while one process owns the radio connection.

**Files:** Create `packages/emergency-gateway/src/*`, tests and README; create mobile `features/emergency-radio/gateway/*` and `apps/mobile/tests/regression/emergency-radio-gateway.test.ts`; modify `apps/mobile/app.json` for approved iOS local-network usage text and Android network configuration after Task 2 approval.

**Acceptance:** Red tests exercise a generated signed envelope through a fake LAN and fake radio. A missing or false gateway-local activation flag refuses client service and radio forwarding even when paired; the mobile gate and signed transmit lease independently block QR pairing, discovery and local-network permission prompts. Only with controlled activation does the gateway bind to an allowlisted local interface and accept an authenticated TLS/pinned-certificate client; it validates the shared contract including lease signature/expiry and community/device/epoch binding, limits body/queue size, persists before ACK and never becomes an internet relay. Persistence uses a fixed private application path or private `mkdtemp` test directory, never an env-selected path or fixed temp filename. Configure and read back the gateway node's lawful region/private channel/epoch key; reject mismatches. Multiple local clients cannot each cause duplicate sends. A disconnected radio leaves messages queued, and a wrong community/epoch is rejected. A real radio adapter is selected only after its library proof and manifest approval. Broad Android cleartext access is not silently added.

**Red case:** A paired client forwards with the gateway gate false, a phone pairs with its mobile gate false, an unpaired client forwards with the gate true, a public-channel gateway node sends, or two retries create two logical packets.

**Verification:** gateway unit/regression suites, named mobile `tests/regression/emergency-radio-gateway.test.ts`, a local fake-gateway run and path/gate red controls. Hardware gateway run remains not run until devices exist.

## Task 8: Build the gated member Settings and short-message flow

**Goal:** Give members an honest UI for readiness and the three fixed messages.

**Files:** Modify `apps/mobile/app/(tabs)/profile.tsx`, mobile API/store as needed; create `apps/mobile/app/emergency/*`, feature UI and tests.

**Acceptance:** Red UI tests first. Settings shows admin/member preparation, community policy, consent/credential/lease expiry, `rotation_required`, explicit region and connected transport. Online key enrollment may work while transmission is gated; an absent/false mobile-build gate or absent/stale backend-signed transmit lease shows prepared/unavailable and cannot scan, pair, send or request BLE/local-network permissions. A community setting cannot override either gate. When enabled in controlled tests, the composer offers exactly safe/need-help/can-help and optional manual coarse location; no free text or automatic GPS. Transport stages match stored evidence; disconnects and expiry show failure, never a success banner.

**Red case:** A disabled user can transmit, a stale member sees send enabled, or the UI calls a radio ACK a peer receipt.

**Verification:** mobile named Jest suite, type-check and UI/accessibility review; physical-device interaction not run without phones.

## Task 9: Exercise the shared recovery contract

**Goal:** Show both transports obey the same retry, dedup and receipt rules.

**Files:** Create or modify `apps/mobile/features/emergency-radio/storage.ts`, native throwing-store adapter, cycle/outbox and regression tests; add gateway integration-style fake transport tests. Keep `features/emergency-drill/*` unchanged and isolated.

**Acceptance:** Red tests first. The production store rejects a failed native write; neither a BLE/gateway ACK nor a peer receipt is recorded before durable persistence. Both direct and gateway fake paths queue offline, survive restart, retry after a lost response, keep one peer record, and report sync only if a real production sync owner exists. If no production sync endpoint is designed, display only peer receipt and leave sync explicitly unavailable; the synthetic sink never becomes a production dependency. No automatic fallback between BLE, gateway and Sprint 157 HTTP simulation. Re-run the release exclusion test's positive controls against the new module graph.

**Red case:** An injected storage write failure still yields an ACK/completed stage, a missing peer receipt looks complete, or an HTTP simulator response counts as radio evidence.

**Verification:** named mobile and gateway regression suites with cache disabled; `npm test -- --force` at the final head.

## Task 10: Prove release isolation and activation gate

**Goal:** Prevent the synthetic drill and fixture from entering releases and prevent inert emergency code from activating.

**Files:** Modify `apps/mobile/tests/regression/emergency-drill-release.test.ts`, add iOS/gate/Hermes-portability tests; inspect `apps/mobile/app.json` and produced native Android/iOS artifacts; modify `apps/mobile/index.js` only if needed.

**Acceptance:** Release bundle source maps for Android and iOS exclude every `features/emergency-drill/` module, with positive controls that find drill modules in a development bundle. The production shared core bundles for Hermes without Node-only `crypto`, `Buffer` or `node:*`; a source gate fails on those imports/globals. Production radio code may be packaged, and approved BLE/local-network permissions plus store disclosures may be declared, but no scan, pairing, permission prompt or send starts with the mobile-build gate false or a missing/stale backend-signed transmit lease. The backend independently refuses lease issuance while false; the local gateway refuses forwarding while false. Inspect actual Android and iOS native permission manifests and release artifacts if available, recording missing toolchain/device checks separately. No new gate passes solely because a string marker is absent.

**Red case:** An imported synthetic transport slips into a release, a Node-only crypto import reaches Hermes, or a false gate starts a BLE scan, LAN pairing or permission prompt.

**Verification:** named release regression suite; available native build/artifact inspection; `git diff --check`.

## Task 11: Author guides and decisions

**Goal:** Give members and operators accurate setup, limits and recovery instructions.

**Files:** Create the new transport ADR and `.realizes.json` link file at the live next number, `docs/guides/iphone-emergency-drill.md`, `docs/guides/emergency-radio-hardware.md` and public `docs/guides/emergency-radio.md`; modify ADR-113 and its `.realizes.json`, `docs/adr/README.md`, Android drill guide, mobile README, `scripts/lib/doc-routes.js` and `tests/regression/sprint-151-adr-nav.test.ts`; consult `docs/adr/nav-groups.json` for ADR header metadata and regenerate landing docs.

**Acceptance:** ADR starts from `docs/adr/template.md`, has plain words first, records two-admin recovery authority versus one-admin enrollment approval, 30-day maximum, signed bundle/client key flow, membership-writer rotation, key-on-radio exposure, release permissions/disclosures, one-radio gateway topology, activation policy and non-claims. Recheck number on live master and open PRs at authoring time; ADR-114 was only available at planning time. ADR-113 keeps its Android drill title/scope, excludes the synthetic drill and distinguishes inert production BLE code; update both ADR link files. The public member guide plainly says the mode is unavailable while gated. The private Android/iPhone drill and hardware guides cite current sources, region legality, two matching US-band direct radios and gateway equipment, one-client limit, node key exposure and not-run evidence. Register only the public guide in `GUIDE_ORDER`/`GUIDE_SLUGS`; no generated page is hand-edited. Review any license-family words in new ADR/guide prose against the license claim gate, deliberately enumerating or allowlisting genuine dependency-license discussion.

**Red case:** A guide says one admin radio grants all members LoRa access, or a generated page omits the new ADR/guide.

**Verification:** `npm run docs:readability -- docs/guides docs/adr`; `npm run feedback:check`; landing docs generation, ADR nav/menu, link-file, license-claim and doc-context drift gates.

## Task 12: Reconcile context, registry, integration and version

**Goal:** Make the new policy and tests discoverable, and apply the selected release bump to the live base.

**Files:** Modify `services/community-service/CONTEXT.md`, `services/registry.json`, `packages/shared/CONTEXT.md`, `packages/claude.md`, mobile context and handoff; complete the root `tests/integration/sprint-158-emergency-policy.integration.test.ts` begun in Task 1; modify root `package.json` and the two root `package-lock.json` version fields after approval.

**Acceptance:** Complete the root real-DB integration test red before any last API wiring fix; it runs under `tests/jest.integration.config.js` and proves legacy migration/default-off/reapply, admin/member separation, cross-community denial, revoked/rotation-required state and stale credential denial. No service-local integration suite is credited as root CI integration. Task 2 already put gateway `tsc --noEmit` and all pinned rosters in blocking CI; confirm a deliberate gateway type error failed that step. Compare all service/endpoint/schema claims with the live registry and docs. Re-fetch master; if it is still v11.132.0, set all three root version fields to v11.133.0; otherwise ask the maintainer to reconcile the selected version before editing. Parsed lock diff includes only approved dependency changes and the root version fields, preserving unrelated metadata.

**Red case:** A cross-community read succeeds, the named integration test is absent from the CI-selected root suite, or an introduced gateway type error leaves CI green.

**Verification:** `npm run test:integration --workspace=tests` on disposable DB; gateway `type-check` and all pinned-roster gates; `npm run analyze:services` if dependencies changed; `npm run feedback:check`; version/lock diff review.

## Task 13: Run SDLC quality gates on the full branch

**Goal:** Resolve correctness, security and clarity findings before PR creation.

**Files:** Full branch diff, handoff and Validation ledger draft.

**Acceptance:** Run TDD/unit/regression, `/simplify`, `/code-review`, `/security-review`, and `process-reviewer` once on the full diff. Verify each finding under `review-response`, apply Step 5e to the class, and record fix/check/gotcha/sweep. Review schema, crypto, release gate, gateway bind/auth, dependency and privacy boundaries. Security audit and CodeQL remain standing CI gates. Record exact SHA, command, exit status, cache state and limitations. Missing hardware checks are not run.

**Red case:** A forged packet, public-channel payload, bypassed gate or unpaired LAN request still passes a named test/gate.

**Verification:** `/simplify` on full diff; `/code-review` on full diff; `/security-review` on full diff; `process-reviewer` once; `npm test -- --force`.

## Task 14: Final verification and PR

**Goal:** Give Codex one reviewable, pushed head with truthful evidence.

**Files:** Final diff, `.claude/handoff/CURRENT_HANDOFF.md`, PR description.

**Acceptance:** Type-check affected workspaces, run `/pre-commit-check` once (`bash scripts/pre-commit-check.sh`), keep normal pre-commit/pre-push hook feedback, commit and push. Open the PR using every heading in `.github/pull_request_template.md`, including a Validation ledger whose rows name the exact head, command, exit, cache and limitations. Confirm the Sprint 157 post-merge records are in the first PR. Read required CI jobs on that head. Give Codex the Step 5d self-contained PR review packet; do not merge or deploy.

**Red case:** A required CI job or named test is missing/red while the PR ledger claims green, or the PR omits the inherited post-merge records.

**Verification:** affected workspace `type-check`; `/pre-commit-check`; `git diff --check`; `gh run view <id> --json conclusion,jobs` for each workflow on the pushed head.

## Task 15: Merge, deploy and activation — future maintainer authorization only

**Goal:** Keep product operations separate from implementation and review.

**Files:** PR, release and handoff records only after the maintainer's own word.

**Acceptance:** After Codex PR review passes, ask the maintainer for a separate merge/deploy decision and disclose that `scripts/deploy.sh` applies new migrations to the demo database during deployment. Use `/deploy` only after authorization. A subsequent hardware/security review and separate maintainer decision are required to open the global activation gate; merging v11.133.0 leaves it false. No demo data reset or rotation is implied.

**Red case:** Deployment or activation proceeds solely because CI or a code review passed.

**Verification:** record approved exact-head CI/deploy evidence and hardware acceptance if and when those steps occur; otherwise mark not run.
