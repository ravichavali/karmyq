# Sprint 158 planning — community emergency radio foundation

**Date:** 2026-12-19
**Branch:** `feature/sprint-158-emergency-radio-drill`, created from `origin/docs/sprint-157-post-merge` at `8fc50435bf11420d9188e7626e2e7f1657a4cc3c` after `git fetch origin`. Master at the planning check was `85fe66711f2bde1012dbb383953141a6847ee8ff`, v11.132.0. The Sprint 157 post-merge records must ride with Sprint 158's first PR.
**Status:** Claude Step 5c round 1 reviewed pushed `9edbb084` and returned FAIL, 4 P1. Codex verified the findings and revised the planning packet; round 2 read-only review is next. Implementation has not begun.
**Goal:** Put a gated community emergency mode in the member app with signed short messages over direct BLE radios or a one-radio local gateway, while keeping activation blocked until hardware and security acceptance.
**Version:** v11.133.0 chosen by the maintainer from the checked v11.132.0 master; Claude must recheck live master before the edit.

## Quick Start

1. Read this handoff, the [Sprint 157 merge record](archive/2026-12-19-sprint-157-android-emergency-drill-merge-record.md), the [Sprint 158 design](../../docs/superpowers/specs/2026-12-19-sprint-158-emergency-radio-drill-design.md) and the [plan](../../docs/superpowers/plans/2026-12-19-sprint-158-emergency-radio-drill.md).
2. **Next is Claude's read-only Step 5c round 2 planning review, not implementation.** Confirm the pushed branch/head SHA in the new review prompt. The reviewer follows `.claude/skills/sprint-planning/SKILL.md` Steps 4, 5, 5b, 5c and 5e, checks round 1 fixes and returns findings. Codex verifies each finding, sweeps its rule across the whole repo, adds a failing check where feasible, records a gotcha when relevant, then commits and pushes the synchronized planning files before another round.
3. For execution after planning PASS, reuse this existing task branch. On another machine, `git fetch origin` and track `origin/feature/sprint-158-emergency-radio-drill` at the reviewed SHA. Only if creating the sprint branch for the first time, use `git switch -c feature/sprint-158-emergency-radio-drill origin/docs/sprint-157-post-merge`. Never branch from stale local master and never push docs-only changes to master (master pushes deploy).
4. Open `docs/superpowers/plans/2026-12-19-sprint-158-emergency-radio-drill.md`; invoke `superpowers:subagent-driven-development` directly (or `superpowers:executing-plans`). There is no `/execute-plan` slash command.
5. After every group of at most 3 tasks, and before a long suite or subagent review, commit and update this handoff's task state, SHA, evidence and waiting point. A mid-sprint pickup reads this handoff, never reconstructs progress from `git log`.
6. Before Claude's first manifest or lockfile edit, Claude must present exact dependency versions, compatibility/license/provenance evidence and lock delta to the maintainer and obtain approval. No merge, deployment, activation or demo data operation without the maintainer's own word.

## Roles for Sprint 158

The maintainer said on 2026-12-18: "I will let codex plan the sprint. You review the plans, You implement and codex
reviews implementation."

| Step | Agent |
|---|---|
| Sprint planning, Steps 1 to 5b (brainstorm with the maintainer, spec, plan, handoff, self-audit) | Codex |
| Planning review, Step 5c (with Step 5e on each finding) | Claude |
| Implementation, the four gates and the PR | Claude |
| PR review, Step 5d | Codex |

The Step 5c and 5d rules are unchanged: full planning rounds 1 and 2, a P1-only stop rule from round 3, and the cap that sends open P1s to the maintainer. The Step 5d PR review is done on the pushed exact head and its required CI jobs.

## Confirmed scope and arc

The maintainer enlarged the initial Android physical-device-readiness proposal. Sprint 158 now plans the member Settings path for Android and iPhone, community-admin online enablement, admin-device and member-key clients, pre-enrolled offline membership, three short statuses (`safe`, `need_help`, `can_help`), optional manually chosen coarse location, direct BLE to a Meshtastic node, and a one-radio local gateway for nearby phones over local Wi-Fi. The release gates remain false until a **separate** maintainer activation decision after hardware and security evidence. Online enrollment is allowed while gated, but the backend issues no signed transmit lease; a mobile client needs a current lease to send offline. A radio cannot serve multiple phone clients on its own; the gateway owns the one radio connection. Region is explicit and globally configurable, with initial eventual hardware tests in the US. The chosen release target is v11.133.0, not a major release. The maintainer chose to include BLE and local-network permission declarations and store disclosures in release builds now while runtime prompts, pairing and sends remain gated.

Sprint 157's generated-identity HTTP drill remains a simulation and release-excluded under ADR-113. Sprint 158 adds a separate production-policy and transport ADR and amends ADR-113 to distinguish the synthetic drill from inert production radio code. New ADR number: master `85fe6671` had ADR-113 highest and GitHub listed zero open PRs at the 2026-12-19 planning check; ADR-114 was then next available but is **not reserved**. Recheck when writing the ADR. The [Sprint 157 merge record](archive/2026-12-19-sprint-157-android-emergency-drill-merge-record.md) and the other post-merge records are inherited by this branch and its first PR.

## Sprint 157 post-merge records inherited from the base

- The Sprint 157 handoff was archived as a merge record with merge, review and deploy evidence.
- ADR-113 was marked Implemented with native release APK inspection still pending; the ADR index and landing pages were updated.
- BUG-139, BUG-140 and BUG-141 were marked deployed with Sprint 156 (#360, v11.130.0, 2026-12-17).
- The `fixture/server.js` and flush-test comments now explain the Windows EPERM folder-flush case. These are comment changes only.

## ⚠️ Critical Implementation Notes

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

## Waiting on the maintainer — do not start the dependent action without authorization

- **Dependencies and manifests:** Claude asks who holds the dependency lane, then shows the exact BLE/protocol/secure-key/crypto/mobile-TLS/gateway set, peer ranges, provenance, scratch-copy compatibility evidence and parsed lock delta before the first repository manifest or lockfile edit. Native proof not run requires an explicit maintainer decision to proceed on partial evidence or stop. This planning packet does not approve any package.
- **Hardware and activation:** no Android phones, iPhone or radios yet; Mac/Xcode available. The maintainer chooses purchases. Both direct and gateway physical acceptance, native Android/iOS artifact checks where unavailable, and release-gate activation remain pending. Initial radio tests are US-band; each future deployment selects its lawful region. Candidate hardware and constraints are in the spec and planned guide.
- **Demo stories:** about 2026-12-25 they reach deletion (measured 2026-12-17, not checked again). Rotating them is a demo data operation and still needs the maintainer's own word.
- **Dependabot alerts #195 and #196 (SLA 2026-12-30):** PR A shipped the fix, but closure is not verified. The alert APIs returned HTTP 403 to prior agent sessions; the maintainer reads them.
- **Remote branch `feature/sprint-157-android-emergency-drill`:** merged, not deleted yet.
- **Sprint 157 Android acceptance:** the two-emulator drill and native release APK inspection were not run in Sprint 157. This sprint's real Android/iOS and gateway acceptance also waits on devices/toolchains; do not mark either passed from a fake adapter.
- **ADR-112 (Community Decay Settings):** still reads Accepted although Sprint 155 merged it; check deploy evidence before marking Implemented.

## Carry-forward and persistent context

- Open bugs including BUG-137, BUG-138, BUG-142 and BUG-144 to BUG-148 remain in `docs/BUGS.md`; Sprint 158 does not silently claim them fixed. BUG-145 and BUG-147 concern reset/database safety outside this radio scope.
- The four Sprint 156 self-check notes remain in the [Sprint 156 merge record](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md). Sprint 157's `apps/mobile/utils/storage.ts` write-error swallowing (also used by sign-in storage) remains a follow-up unless the implementation changes it with separate evidence.
- `apps/mobile` release exclusion depends on `index.js` and `apps/mobile/tests/regression/emergency-drill-release.test.ts`. Mobile Jest discovers `tests/tdd/` in routine runs; shared Jest selects only source `__tests__` files; `.npmrc` disables lifecycle promotion. Community-service routine Jest cannot reach a DB; root CI integration selects only `tests/integration/*.integration.test.ts`. The gateway must join the pinned CI type-check, Jest/ts-jest and license/manifest-count rosters. The service DB role bypasses RLS, so emergency queries need explicit community predicates. Emergency people-bearing GETs must enter the person-field allowlist/inventory gate.
- The original handoff's waiting items and Sprint 157 merge record remain the historical source for deployment and hardware facts; no demo operation, alert closure or native acceptance was checked in this planning turn.

## Planning self-audit and review

- **Step 5b:** self-audit at `8fc50435bf11420d9188e7626e2e7f1657a4cc3c`: 5 findings fixed. Checked citations, real CI/Jest selectors, migration/dependency ordering, false release gates and enumerated identity/claim scope. The fresh-context review found the five classes below; each was verified against repository config or the plan before correction.
- **Step 5b revision:** self-audit at `9edbb08461242e4b2bc0a49c01f5e5c60f0f6871`: 2 findings fixed. A fresh-context reviewer verified citations, actual CI/Jest selectors, migration/dependency order and writer enumeration. It found that an online backend gate lacked an offline enforcement artifact; the spec and Tasks 1, 3–8 and 10 now require a signed, expiring transmit lease, bounded packet proof and explicit outage revocation limit (`offline-send-needs-a-local-authorization-proof`). Task 5 now requires two different live admins to designate their own devices. No product code or runtime test changed in this planning pass.

| Finding rule | Whole-planning-packet sweep and correction | Planned failing check / gotcha |
|---|---|---|
| A new shared test must run in its actual Jest tier | Searched spec, plan and handoff for shared test paths and TDD claims; placed packet tests in `packages/shared/src/emergency/__tests__/` and named the real selector. | Task 3 proves `--listTests` includes the red forged-packet test. The selector exception is recorded in spec verification and this handoff. |
| Two recovery authorities mean distinct live admins and devices | Searched admin/key/enrollment claims and schema sketch; added device ID and distinct user/device/key checks, with physical custody left for hardware acceptance. | Task 4 red case includes one admin with two keys and one device ID with two keys. The distinction between an ID and custody is recorded in spec data model. |
| A returned credential must exist in storage | Searched enrollment schema, endpoint and tasks; added `signed_credential` to the schema sketch and Task 4 storage contract. | Task 4 red case requires missing/stale credentials to fail. The storage contract is recorded in spec API and data model. |
| Every transport fails closed at its own activation gate | Searched all gate claims; added gateway-local false default to architecture, gateway task, release gate task and critical note in all three files. | Task 7 rejects a paired client's send with the gateway gate false; Task 10 requires an independent gateway false-gate check. Gateway deployment remains forbidden before acceptance. |
| New gateway TypeScript is in blocking CI | Searched CI/type-check claims; added the explicit CI roster and regression gate to file map and Task 2. | Task 2 proves a deliberate gateway type error fails CI. The pinned-roster trap is recorded in the new workspace gotcha. |

**Planning check evidence:** `npm ci`, knowledge-graph impact and `git diff --check` passed; the normal pre-commit feedback hook passed. The first pre-push run of the full unit/regression suite **failed** under parallel load: social graph had Jest 10-second test timeouts, and four notification Expo child-process checks exceeded their 20-second bound. Both workspaces passed when run alone (social graph: 12 unit + 400 regression, 3 todo; notification: 122 total). The full pre-push gate is **not green**; database integration was skipped because no database target is available. The docs-only branch push uses the repository's documented `SKIP_PREPUSH=1` escape, with this failed gate disclosed. Native Android/iOS builds, physical phones, radios, live gateway and emergency activation checks are not run in planning.
- **Step 5c:** round 1 FAIL at `9edbb08461242e4b2bc0a49c01f5e5c60f0f6871`: 4 P1, 9 P2 and 5 P3 findings. Every finding was verified; the spec's planning-review table quotes and classifies them. The Step 5e sweep ledger below names each rule, repository search, files corrected, planned failing check and gotcha. Round 2 is pending at the next pushed head. The user authorized planning only, so no product code or runtime test was added in this revision; each feasible failing check is a named implementation acceptance gate.
- **Step 5d:** Codex reviews Claude's implementation PR after its exact-head validation ledger and required CI jobs are available.

### Round 1 Step 5e sweep ledger

Searches below used `rg` across the named repository roots, not only the changed lines. Historical Sprint 157 records and demo/seed writers were inspected but remain out of the product-code scope of this planning revision. Checks named here are implementation tasks because this turn may edit planning/process documentation only.

| ID, rule | Repository sweep and all planning/process fixes | Planned failing check; gotcha |
|---|---|---|
| R1-1, route inputs need a device producer and storage | `rg -i 'emergency.*(enroll\|credential\|admin\|key)' docs apps services packages tests`; fixed spec data/API/mobile flow, plan Task 5 and handoff scope. | Client-produced consent/envelope API contract fails without a client; `offline-emergency-provisioning-needs-device-clients`. |
| R1-2, a workspace joins every pinned roster | `rg 'EXPECTED_.*WORKSPACES\|toHaveLength(20)\|type-check --workspace' tests .github scripts`; fixed spec verification, plan file map/Task 2 and handoff CI note. | Missing gateway fails CI/Jest/license roster controls; `new-workspaces-join-pinned-gates`. |
| R1-3, DB tests run only in a DB tier | `rg 'db-wip\|integration.test.ts\|migration' tests services/community-service`; fixed spec tier statement, plan Tasks 1/4/12 and handoff tier note. | Static bad DDL fails service regression; legacy-row/reapply fails root integration; extended `root-integration-tests-are-type-checked-strictly-in-ci`. |
| R1-4, dependency approval precedes repository edits | `rg 'manifest\|lockfile\|native build\|npm install --workspace' claude.md docs apps`; fixed spec dependency note/critical note, plan Tasks 1/2, handoff waiting item. | Scratch proof or explicit partial-proof choice blocks first edit; `native-dependency-proof-before-repo-manifest`. |
| R1-5, people-bearing GETs use the shared allowlist | `rg 'PEOPLE_DATA_ROOTS\|inventory\|personFields' tests services packages docs`; fixed spec API, plan file map/Task 4 and handoff CI note. | Bad emergency GET fails people-data gate; extended `people-data-reads-go-through-person-field-allowlists`. |
| R1-6, production outbox writes fail loudly | `rg 'storage\|outbox\|persist' apps/mobile docs`; fixed spec core/critical note, plan Task 9 and handoff note. | Injected native write failure blocks ACK/progress; `radio-outbox-writes-must-throw`. |
| R1-7, portable crypto proves Hermes reachability | `rg 'testEnvironment\|Buffer\|node:crypto\|crypto' apps/mobile packages/shared tests`; fixed spec core/note 10, plan Tasks 3/10 and handoff note. | Node-global source gate and Hermes bundle fail; `portable-radio-crypto-needs-hermes-proof`. |
| R1-8, Expo-family additions join Dependabot's ignore inventory | `rg 'expoFamily\|sdkManagedNames\|ignoreIssues' tests .github apps`; fixed plan file map/Task 2 and dependency note; package choice still pending. | Existing Expo alignment gate fails a missing ignore; existing `dependabot-regenerates-expo-sdk-breaks`. |
| R1-9, license-family prose is reconciled to the claim gate | `rg 'CLAIM_SCAN_ALLOWLIST\|CLAIM_VOCABULARY' tests docs`; current plan/handoff are allowlisted, future ADR/guide is not; fixed plan Task 11 and spec guide note. | Direct license gate fails unenumerated prose; existing `license-gate-flags-claim-phrases-in-any-tracked-file`. |
| R1-10, gateway persistence has a CodeQL-safe path | `rg 'tmpdir\|mkdtemp\|DRILL_SINK_FILE\|Code Scanning Gate' apps packages docs .github`; fixed spec gateway, plan Task 7. | Path red control and Code Scanning Gate; widened `fixture-file-paths-from-env-or-temp-fail-codeql`. |
| R1-11, permission declarations do not activate transports | `rg 'permission\|cleartext\|local.network\|Bluetooth' apps/mobile docs .github`; fixed spec policy/permission note, plan Tasks 6/7/10, handoff confirmed scope after maintainer answer. | False gate blocks prompts/pairing; native manifest inspection; `release-permissions-do-not-activate-radio`. |
| R1-12, every live membership/community writer preserves key safety | `rg -i '(update\|delete from\|insert into)\s+communities.members\|UPDATE\s+communities.communities' services apps packages scripts infrastructure`; fixed spec schema/API lifecycle and plan Tasks 1/4/12. Included social-graph invitation joins as no-auto-enrollment; demo/seed writers are read only here. | Removal/demotion/archive/split/fusion sets rotation-required; DB backstop red proof; `offline-emergency-provisioning-needs-device-clients`. |
| R1-13, each radio is explicitly provisioned | `rg 'region\|channel\|Meshtastic' docs apps packages services`; fixed spec radio/key exposure, plan Tasks 6/7/11 and handoff critical note. | Fake-node wrong-region/public-channel readback fails; `offline-emergency-provisioning-needs-device-clients`. |
| R1-14, docs routes and ADR links use live sources | `rg 'GUIDE_ORDER\|GUIDE_SLUGS\|realizes.json\|sprint-151-adr-nav' docs apps/claude.md scripts tests`; fixed spec guide, plan file map/Task 11, `apps/claude.md` and landing gotcha. | Generator, ADR menu/link and drift gates fail missing registration; `landing-docs-are-generated-never-authored`. |
| R1-15, named Jest verification selects a real file | `rg 'emergency-radio-gateway\|testMatch' apps/mobile docs`; fixed plan Task 7 path/verification. | Named `--listTests` must include the suite; no persistent gotcha needed for this local typo. |
| R1-16, execution runs advisory graph impact once | `rg 'kg -- impact' claude.md docs scripts`; fixed plan Task 1. | Command output is the check; no new trap beyond the existing Setup rule. |
| R1-17, deploy authorization names migration effect | `rg '.env.demo\|apply-migrations' scripts/deploy.sh scripts/apply-migrations.sh docs`; fixed plan Task 15, handoff authorization note and expanded `demo-host-scripts-cwd-and-sourced-env`. | Future deploy ask names the migration target; `demo-host-scripts-cwd-and-sourced-env`. |
| R1-18, ADR-113 remains an Android drill record | `rg 'ADR-113\|realizes.json' docs apps scripts tests`; fixed spec guide and plan Task 11, preserving title and updating its link file. | ADR link/menu gates fail stale relation; `landing-docs-are-generated-never-authored`. |

## Execution progress

| Task | State | SHA | Evidence / waiting point |
|---|---|---|---|
| 1–15 | Not started | — | Claude starts only after planning review PASS; Task 15 needs separate maintainer authorization. |
