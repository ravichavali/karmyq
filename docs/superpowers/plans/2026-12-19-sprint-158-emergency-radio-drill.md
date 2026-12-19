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
| `infrastructure/postgres/migrations/20261219-emergency-radio-policy.sql` (proposed name) | Add disabled policy, admin-key and member-enrollment tables |
| `packages/shared/src/emergency/*` and `src/emergency/__tests__/*` | Portable envelope, status, signature/credential and blocking red-first checks; shared Jest does not select `tests/tdd/` |
| `packages/emergency-gateway/package.json`, `src/*`, `tests/*` | Private local one-radio gateway with fake radio and LAN adapters; no deploy target |
| `services/community-service/src/routes/emergency.ts`, `src/services/emergency*.ts` | Online policy, admin-key and enrollment routes with live membership checks |
| `apps/mobile/features/emergency-radio/*`, `apps/mobile/app/emergency/*` | Member UI, durable outbox, direct BLE and gateway adapters |
| Changed-workspace `tests/tdd/sprint-158-*.test.ts` then `tests/regression/` | Red-first behavior checks promoted manually into blocking tiers |
| `tests/integration/sprint-158-emergency-policy.integration.test.ts` | Real-DB policy and cross-community denial contract |
| `docs/guides/iphone-emergency-drill.md`, `docs/guides/emergency-radio-hardware.md`, member guide | iOS, equipment and member instructions |
| `docs/adr/ADR-{live-next}-emergency-radio-policy.md` and link file | Community emergency policy/transport decision; number checked at authoring time |

### Existing files to modify

| File | Change |
|---|---|
| `infrastructure/postgres/init.sql` | Regenerate from migration, never hand-edit |
| `services/community-service/src/index.ts`, `CONTEXT.md`, `services/registry.json` | Register and document new routes/data ownership |
| `packages/shared/package.json`, `CONTEXT.md`, `packages/claude.md` | Declare portable export and new private gateway workspace |
| `apps/mobile/package.json`, `app.json`, `app/(tabs)/profile.tsx`, `claude.md`, `README.md` | Approved dependencies, permissions and gated Settings flow |
| `apps/mobile/tests/regression/emergency-drill-release.test.ts`, `docs/adr/ADR-113-android-emergency-drill-release-exclusion.md` | Keep synthetic drill out of both release bundles; distinguish inert production BLE code |
| `docs/guides/android-emergency-drill.md`, `docs/adr/README.md`, landing source/outputs | Guides and ADR navigation generated from source |
| `.github/workflows/ci.yml`, `tests/regression/sprint-122-ci-type-check-gate.test.ts` | Add gateway to CI's explicit blocking type-check roster and its gate |
| `package.json`, `package-lock.json`, `.claude/handoff/CURRENT_HANDOFF.md` | Live-master release version, approved dependencies, execution state |

## ⚠️ Critical Implementation Notes (read before Task 2)

1. Member emergency mode is off by default, and mobile-build, backend and gateway-local release gates stay false until the maintainer authorizes activation after hardware and security acceptance. A Settings row or merged code is not an emergency-readiness claim. Tests use generated identities only; no demo data operation is authorized.
2. A community admin enables policy while online; members pre-enroll while online. A single Meshtastic radio supports one active client. The shared path needs a powered local gateway plus local Wi-Fi; phones outside that local link need another gateway or their own radio. Do not describe one admin radio as granting everyone coverage.
3. Use three fixed statuses and optional manually selected coarse location. No free text, automatic GPS, names, phone numbers or precise coordinates. Require current signed membership, explicit region and a non-default private channel; reject stale credentials, wrong epoch, forged messages and oversize packets before send or display.
4. A BLE write, gateway acceptance or local radio ACK is not peer receipt. Persist before acknowledging; keep radio handoff, peer receipt and server sync separate and idempotent across retries. Never silently fall back between direct BLE, gateway and HTTP simulation.
5. Keep Sprint 157's synthetic drill and fixture out of Android and iOS release bundles. A production native BLE module is distinct from that drill and remains inert behind the release gate. Prove the boundary with module-list positive controls and native artifact checks; a navigation guard or marker absence alone is insufficient.
6. Before the first manifest or lockfile edit, obtain the maintainer's approval of exact dependency versions and lock impact. Prove installed Expo/RN, iOS/Android and current Meshtastic protocol compatibility; if either transport cannot be supported, stop and replan instead of shipping an improvised protocol.
7. Schema and API work begins with live auth/community ownership and migration conventions. No legacy community becomes enabled. New tests and gates name a known bad input they reject and a positive path; verify their actual blocking CI tier, since `.npmrc` disables lifecycle scripts.
8. Derive the chosen v11.133.0 bump from live master before editing root manifest and lock version fields. Recheck the next ADR number against master and open PRs when used; no number is reserved. Merge, deploy, activation and demo data operations need the maintainer's own word.

## Task 1: Confirm base, prove feasibility and add disabled schema

**Goal:** Establish the first implementable data boundary without enabling a legacy community.

**Files:** Create `infrastructure/postgres/migrations/20261219-emergency-radio-policy.sql`, community-service `tests/tdd/sprint-158-emergency-schema.test.ts`; regenerate `infrastructure/postgres/init.sql`.

**Acceptance:** Re-fetch origin, confirm the post-merge records and current master/version, read local context and gotchas. Perform a read-only compatibility spike for both direct React Native BLE and a Node gateway against the installed toolchain before schema work; stop if either path lacks a credible supported implementation. Write a red migration test first, then an additive guarded migration and regenerated init artifact. Existing communities remain off, duplicate migration application is safe, and two designated admin keys are required for enablement. Dry-run only on a disposable database.

**Red case:** An existing community becomes enabled by migration, or the migration re-run changes rows/objects unexpectedly.

**Verification:** `git rev-parse HEAD`; `git rev-parse origin/master`; disposable DB migration check; `npm run type-check --workspace=services/community-service`. Record any unavailable DB check as not run under Setup.

## Task 2: Resolve dependencies and establish blocking test tiers

**Goal:** Make the direct BLE, protocol, crypto and gateway packages reproducible before implementing transports.

**Files:** Modify only after approval: `apps/mobile/package.json`, `apps/mobile/app.json`, `packages/shared/package.json`, `package-lock.json`; create `packages/emergency-gateway/package.json`, its Jest config and first `tests/tdd/` file.

**Acceptance:** Show the maintainer the exact selected versions, Expo/RN native build proof, Meshtastic protocol packaging, licenses, provenance and parsed lock delta; ask before the **first** manifest or lock edit. Install only the approved set. No package is imported by a workspace that fails to declare it. Gateway tests must be selected by root `npm test`/CI, and mobile red tests must be kept uncommitted until green because its broad Jest matcher also runs `tests/tdd/`. With `.npmrc` `ignore-scripts=true`, promote passing workspace TDD tests manually to regression.

**Red case:** A required native module cannot load in the actual Expo build, or a red gateway test is silently skipped by the root suite.

**Verification:** `npm ci --engine-strict`; `npm test --workspace=packages/emergency-gateway -- --listTests`; `npm test --workspace=apps/mobile -- --listTests`; record native build evidence or not-run reason.

## Task 3: Define and verify the shared offline envelope

**Goal:** Give both transports one authenticated, bounded message contract.

**Files:** Create `packages/shared/src/emergency/*` and red tests under `packages/shared/src/emergency/__tests__/`; modify `packages/shared/package.json` exports/typesVersions and root test mapping if needed.

**Acceptance:** Write red tests before code in the source `__tests__` folder that shared Jest actually selects; keep them uncommitted until green because this workspace has no TDD promotion. Verify `--listTests` includes the suite and a forged generated packet makes it fail. Encode/decode fixed statuses, optional manual coarse-location code, stable ID, community/epoch, member credential, signature, expiry and dedup key. Reject unknown fields, public/default channel, wrong region or epoch, stale membership and malformed/oversize packets. A valid generated test packet passes. Public exports resolve in Node, service tests and mobile Jest. No server-readable community key or real identity enters tests.

**Red case:** A forged or expired generated packet is displayed or forwarded as a valid member check-in.

**Verification:** `npm test --workspace=packages/shared -- --listTests`; `npm test --workspace=packages/shared -- --runInBand`; `npm run type-check --workspace=packages/shared`; run the named red/green suite uncached.

## Task 4: Implement online policy and provisioning

**Goal:** Let live admins prepare a community while preventing unauthorized enrollment and activation.

**Files:** Create `services/community-service/src/routes/emergency.ts`, service helpers and `tests/tdd/sprint-158-emergency-policy.test.ts`; modify route mount and migration if live schema review requires.

**Acceptance:** Red tests precede handlers. Policy starts false. Register two distinct live admin users, device IDs and public keys with proof of possession; one user with two keys or one device ID with two keys does not satisfy enablement. A live admin may configure region and bounded coarse-location choices, then enable community policy only after prerequisites. Target active members consent and receive only their own opaque encrypted key envelope and stored signed credential; other members get no keys. Credential lifetime is at most 30 days; removal or lost device rotates epoch/key while online. Server never stores plaintext channel or private signing keys. The absent/false backend activation flag stays false independent of stored policy. Query filters enforce community isolation because the service DB role bypasses RLS (`infrastructure/claude.md:76-79`).

**Red case:** A non-admin, non-member or member of another community reads an envelope or enables policy; one person or device masquerades as two recovery admins; a missing or stale credential activates the mode.

**Verification:** `npm test --workspace=services/community-service -- sprint-158-emergency`; `npm run type-check --workspace=services/community-service`; promote tests to blocking regression manually.

## Task 5: Add direct Android and iOS BLE transport

**Goal:** Connect a pre-enrolled member to one explicitly selected radio without claiming delivery from a local ACK.

**Files:** Create `apps/mobile/features/emergency-radio/ble/*`, tests and permission configuration; modify `apps/mobile/app.json` only as approved in Task 2.

**Acceptance:** A fake BLE adapter first drives discovery, permission denial, selection, reconnect, send and receive red cases. The real adapter uses the approved supported library and current Meshtastic framing; no improvised protocol. No scan or connection happens while the global gate is false. Explicit region, private channel and credential checks precede send. Android and iOS compile/build on available toolchains; without phones or radios, live BLE exchange remains not run.

**Red case:** A BLE write or node ACK marks a message peer-received, or a disabled mode starts scanning.

**Verification:** mobile named Jest suite and `npm run type-check --workspace=apps/mobile`; local Android/iOS build commands on available toolchains, with exact not-run evidence for absent hardware.

## Task 6: Add the one-radio local gateway

**Goal:** Serve nearby phones over a paired local Wi-Fi path while one process owns the radio connection.

**Files:** Create `packages/emergency-gateway/src/*`, tests and README; create mobile `features/emergency-radio/gateway/*` and tests.

**Acceptance:** Red tests exercise a generated signed envelope through a fake LAN and fake radio. A missing or false gateway-local activation flag refuses client service and radio forwarding even when a client is paired and community policy is enabled. Only with explicit activation does the gateway start bound locally; it then requires pairing/allowlisted local bind to serve other devices, validates the same shared contract, limits body/queue size, persists before ACK, and does not become an internet relay. Multiple local clients cannot each cause duplicate radio sends. A disconnected radio leaves messages queued, and a wrong community/epoch is rejected. A real serial/network radio adapter is selected only after its library proof and manifest approval.

**Red case:** A paired client forwards a packet with the gateway-local gate false, an unpaired client forwards one with the gate true, or two retries create two logical packets.

**Verification:** `npm test --workspace=packages/emergency-gateway -- --runInBand`; `npm test --workspace=apps/mobile -- emergency-radio-gateway`; local fake-gateway run. Hardware gateway run remains not run until device exists.

## Task 7: Build the gated member Settings and short-message flow

**Goal:** Give members an honest UI for readiness and the three fixed messages.

**Files:** Modify `apps/mobile/app/(tabs)/profile.tsx`, mobile API/store as needed; create `apps/mobile/app/emergency/*`, feature UI and tests.

**Acceptance:** Red UI tests first. Settings shows community policy, credential/expiry, explicit region and connected transport. Absent/false mobile build or backend activation flag shows prepared/unavailable and cannot send or request BLE permissions; a community setting cannot override either. When enabled in controlled tests, the composer offers exactly safe/need-help/can-help and optional manual coarse location; no free text or automatic GPS. Transport stages match stored evidence; disconnects and expiry show failure, never a success banner.

**Red case:** A disabled user can transmit, a stale member sees send enabled, or the UI calls a radio ACK a peer receipt.

**Verification:** mobile named Jest suite, type-check and UI/accessibility review; physical-device interaction not run without phones.

## Task 8: Exercise the shared recovery contract

**Goal:** Show both transports obey the same retry, dedup and receipt rules.

**Files:** Modify mobile feature cycle/outbox and regression tests; add gateway integration-style fake transport tests. Keep `features/emergency-drill/fixture/server.js` isolated.

**Acceptance:** Red tests first. Both direct and gateway fake paths queue offline, survive restart, retry after a lost response, keep one peer record, and report sync only if a real production sync owner exists. If no production sync endpoint is designed, display only peer receipt and leave sync explicitly unavailable; the synthetic sink never becomes a production dependency. No automatic fallback between BLE, gateway and Sprint 157 HTTP simulation.

**Red case:** A missing peer receipt still produces a completed stage, or an HTTP simulator response is counted as radio evidence.

**Verification:** named mobile and gateway regression suites with cache disabled; `npm test -- --force` at the final head.

## Task 9: Prove release isolation and activation gate

**Goal:** Prevent the synthetic drill and fixture from entering releases and prevent inert emergency code from activating.

**Files:** Modify `apps/mobile/tests/regression/emergency-drill-release.test.ts`, add iOS/gate tests; modify `apps/mobile/index.js` only if needed.

**Acceptance:** Release bundle source maps for Android and iOS exclude every `features/emergency-drill/` module, with positive controls that find drill modules in a development bundle. Production radio code may be packaged but starts no connection with its mobile-build gate false. The backend and local gateway each have independent false-gate tests. Inspect native Android APK and iOS app artifacts if available, recording missing toolchain/device checks separately. No new gate passes solely because a string marker is absent.

**Red case:** An imported synthetic transport slips into a release, or a false gate starts a native BLE scan.

**Verification:** named release regression suite; available native build/artifact inspection; `git diff --check`.

## Task 10: Author guides and decisions

**Goal:** Give members and operators accurate setup, limits and recovery instructions.

**Files:** Create new transport ADR at the live next number, link file, iPhone/hardware/member guides; modify ADR-113, `docs/adr/README.md`, Android guide, mobile README and landing source/order; regenerate landing docs.

**Acceptance:** ADR starts from `docs/adr/template.md`, has plain words first, records two-admin authority, 30-day maximum, key epoch limits, one-radio gateway topology, activation policy and non-claims. Recheck number on live master and open PRs at authoring time; ADR-114 was only available at planning time. ADR-113 continues to exclude the synthetic drill but distinguishes inert production BLE code. Guides cite current Meshtastic/Expo sources, explain region legality, two matching US-band direct radios and gateway equipment, one-client limit, and not-run evidence. No generated page is hand-edited.

**Red case:** A guide says one admin radio grants all members LoRa access, or a generated page omits the new ADR/guide.

**Verification:** `npm run docs:readability -- docs/guides docs/adr`; `npm run feedback:check`; landing docs generation and the named doc/link gates.

## Task 11: Reconcile context, registry, integration and version

**Goal:** Make the new policy and tests discoverable, and apply the selected release bump to the live base.

**Files:** Modify `services/community-service/CONTEXT.md`, `services/registry.json`, `packages/shared/CONTEXT.md`, `packages/claude.md`, mobile context and handoff; create `tests/integration/sprint-158-emergency-policy.integration.test.ts`; add the gateway type-check command to `packages/emergency-gateway/package.json`, `.github/workflows/ci.yml` and `tests/regression/sprint-122-ci-type-check-gate.test.ts`; modify root `package.json` and the two root `package-lock.json` version fields after approval.

**Acceptance:** Write the root real-DB integration test red before any last API wiring fix; it runs under `tests/jest.integration.config.js` and proves admin/member separation, cross-community denial, default-off and stale credential denial. No service-local integration suite is credited as root CI integration. Give the gateway workspace a blocking `tsc --noEmit` step in CI's explicit roster; update the roster regression gate and prove that a deliberate gateway type error fails that step. Compare all service/endpoint/schema claims with the live registry and docs. Re-fetch master; if it is still v11.132.0, set all three root version fields to v11.133.0; otherwise ask the maintainer to reconcile the selected version before editing. Parsed lock diff includes only approved dependency changes and the root version fields, preserving unrelated metadata.

**Red case:** A cross-community read succeeds, the named integration test is absent from the CI-selected root suite, or an introduced gateway type error leaves CI green.

**Verification:** `npm run test:integration --workspace=tests` on disposable DB; gateway `type-check` and CI roster gate; `npm run analyze:services` if dependencies changed; `npm run feedback:check`; version/lock diff review.

## Task 12: Run SDLC quality gates on the full branch

**Goal:** Resolve correctness, security and clarity findings before PR creation.

**Files:** Full branch diff, handoff and Validation ledger draft.

**Acceptance:** Run TDD/unit/regression, `/simplify`, `/code-review`, `/security-review`, and `process-reviewer` once on the full diff. Verify each finding under `review-response`, apply Step 5e to the class, and record fix/check/gotcha/sweep. Review schema, crypto, release gate, gateway bind/auth, dependency and privacy boundaries. Security audit and CodeQL remain standing CI gates. Record exact SHA, command, exit status, cache state and limitations. Missing hardware checks are not run.

**Red case:** A forged packet, public-channel payload, bypassed gate or unpaired LAN request still passes a named test/gate.

**Verification:** `/simplify` on full diff; `/code-review` on full diff; `/security-review` on full diff; `process-reviewer` once; `npm test -- --force`.

## Task 13: Final verification and PR

**Goal:** Give Codex one reviewable, pushed head with truthful evidence.

**Files:** Final diff, `.claude/handoff/CURRENT_HANDOFF.md`, PR description.

**Acceptance:** Type-check affected workspaces, run `/pre-commit-check` once (`bash scripts/pre-commit-check.sh`), keep normal pre-commit/pre-push hook feedback, commit and push. Open the PR using every heading in `.github/pull_request_template.md`, including a Validation ledger whose rows name the exact head, command, exit, cache and limitations. Confirm the Sprint 157 post-merge records are in the first PR. Read required CI jobs on that head. Give Codex the Step 5d self-contained PR review packet; do not merge or deploy.

**Red case:** A required CI job or named test is missing/red while the PR ledger claims green, or the PR omits the inherited post-merge records.

**Verification:** affected workspace `type-check`; `/pre-commit-check`; `git diff --check`; `gh run view <id> --json conclusion,jobs` for each workflow on the pushed head.

## Task 14: Merge, deploy and activation — future maintainer authorization only

**Goal:** Keep product operations separate from implementation and review.

**Files:** PR, release and handoff records only after the maintainer's own word.

**Acceptance:** After Codex PR review passes, ask the maintainer for a separate merge/deploy decision. Use `/deploy` only after authorization. A subsequent hardware/security review and separate maintainer decision are required to open the global activation gate; merging v11.133.0 leaves it false. No demo data operation is implied.

**Red case:** Deployment or activation proceeds solely because CI or a code review passed.

**Verification:** record approved exact-head CI/deploy evidence and hardware acceptance if and when those steps occur; otherwise mark not run.
