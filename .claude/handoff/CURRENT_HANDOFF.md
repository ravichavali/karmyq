# Sprint 159 — Gateway readiness

**State:** In Codex PR review. Task 0 merged as `30811ec` (PR #364, 2026-12-21). Tasks 1–9 and 1a are done (see *Task status*): [PR #365](https://github.com/ravichavali/karmyq/pull/365) was opened at `59585d0` with same-head validation and CI green. Codex round 1 at `59585d0` was FAIL with 4 P1s and 1 note, all fixed (see *PR review* below). Next: Codex round 2 on the fix head; the PR's Review packet holds the rounds, SHAs and sweeps. Merge only on the maintainer's word.
**Base:** Sprint 158 merged in `903a905b`; the previous handoff is preserved in Git at that commit. Merge is not deployment or hardware evidence.

## Quick Start

1. Read the [design](../../docs/superpowers/specs/2026-12-21-sprint-159-gateway-readiness-design.md) and [plan](../../docs/superpowers/plans/2026-12-21-sprint-159-gateway-readiness.md). Do not start implementation before planning PASS.
2. Reuse the pushed sprint branch on the reviewed SHA. If creating it, base it on fresh origin/master, never stale local master. Do not push planning docs directly to master.
3. Task 0 is merged (PR #364) and the gateway work is in review as PR #365: read its Review packet and Validation ledger first, then *PR review* below. Do not restart implementation tasks; answer the open review round. First confirm the checkout (sprint-planning Step 5f rule 1). In a fresh implementation chat, invoke superpowers:executing-plans. Checkpoint at most every three tasks and before any long suite or review: commit and record task, SHA, evidence and waiting point.
4. Codex builds planning; Claude Duet reviews. Claude Duet builds implementation; Codex reviews. Keep the existing Steps 5c–5e stop rules; any role swap is a proposal in Task 0, not an execution rule.

## Goal

Verify gateway approval before member hello and complete software acceptance without hardware. Physical acceptance may be months out; no acquisition, deploy or production activation is in scope.

## Pairing state and protocol

Verify the prepared community, epoch, pinned release key, region and admin bundle through the gateway-authenticated pre-hello get_gateway_enrollment / gateway_enrollment exchange. Recheck the screen’s attempt after verification and after async signing before member hello. Sign-out, account switch, community switch or epoch change while pending must close with no hello or published session; Task 2 names the red tests. The reply precedes member authentication; only public enrollment may be disclosed to a reachable LAN peer. Task 8 reviews that boundary. There is no old gateway protocol fallback. Offline revocation is not immediate: rotate the epoch and refresh preparation; stale offline authorization can otherwise last until expiry. Device-only checks run later on the Mac/Xcode iOS and Android SDK physical-device benches.

## Critical implementation notes

1. Keep production gates off. Use generated identities and disposable services; do not use demo data.
2. Authenticate the gateway before sending member hello or member data. Verify backend enrollment against the prepared release-key pin and expected community, epoch, gateway identity, link fingerprint, admin bundle and region. Reuse the existing enrollment format and signing primitives rather than designing new cryptography.
3. Fail closed on missing or invalid enrollment and incompatible saved state. Require re-provisioning where legacy records lack the proof; never fall back to unauthenticated pairing.
4. Report software, native artifact and physical results separately. Hardware is not a Sprint 159 exit criterion; activation remains blocked pending physical acceptance and maintainer approval.

## Carry-forward

Physical direct BLE and gateway tests, release APK/IPA evidence, and activation stay pending. Verify deployment, CodeQL and Dependabot state independently rather than inferring it from merge. Do not change demo data.

## Planning review

Round 1: Claude Duet FAIL, three P1s at `84c38ebc`. Round 2: Claude Duet PASS, zero P1s at `99a7a880`, five notes carried into the build. The [spec review table](../../docs/superpowers/specs/2026-12-21-sprint-159-gateway-readiness-design.md#planning-review) records findings, fixes and sweeps. The maintainer used Windows with `--no-verify` for the docs-only planning pushes. Task 0 records the platform where hooks pass; Task 1a covers the two Windows test portability issues.

## Task status

Checkpoint commits are on this branch. Each row names the commit that carries the task.

| Task | State | Evidence | Waiting on |
|---|---|---|---|
| 0 | Merged, `30811ec` (PR #364) | Codex PR round 1 PASS at `2982e967`, 0 P1s. Both notes fixed at `73499d2`. CI green. The PR also carried 7-day ADR-059 exemptions for `plist` and `parse5` (maintainer: "Add exemptions"), which **expire 2026-12-28** | Real dependency fix before 2026-12-28. Maintainer calls still open: make the Review packet a required pr-contract header? Do narrow checks count toward Step 5d's cap? Builder/reviewer role swap? |
| 1 | Done (this checkpoint) | Baseline below | — |
| 1a | Done in code (this checkpoint) | Linux: gateway regression 70/70, community-service schema 11/11, mobile `emergency-radio-gateway` 9/9, gateway `tsc` clean | **win32 run pending** on the maintainer's Windows checkout: `npm test` in `packages/emergency-gateway`, plus `npx jest tests/regression/sprint-158-emergency-schema.test.ts` in `services/community-service`. This Linux runner can't run win32 |
| 2 | Done (this checkpoint) | Red first. Gateway: 5 of 6 failed before Task 3; the after-hello guard passed. Phone: 13 of 13 failed before Task 4. Promoted to `tests/regression/sprint-159-gateway-enrollment.test.ts` in both workspaces once green | — |
| 3 | Done (this checkpoint) | Gateway regression 77/77 with the new file | — |
| 4 | Done (this checkpoint) | Mobile full Jest 248/248 before the last two cases were added; gateway files 23/23 after; mobile `tsc --noEmit` clean | Screen-level check (no alert on a stale attempt, refusal text shown in the pairing flow) is pending on the Mac/Xcode iOS and Android SDK benches |
| 5 | Done (this checkpoint) | `apps/mobile/tests/regression/sprint-159-gateway-drill.test.ts`, 3/3: approved pairing over real loopback TCP (3 phone writes, the status reaches the fake radio once), refusal of an unverifiable approval (2 writes, empty queue, nothing to the radio), and a restart that pairs again without a new setup. **Synthetic only**, not physical acceptance | Physical matrix in the hardware guide |
| 6 | Done (this checkpoint) | ADR-114 decision 9 and *Not claimed*; member guide (refusal and recovery, the offline revocation limit, set up again); hardware guide (approval-check steps and evidence, the *Not run yet* matrix); gateway README; landing ADR-114 and member-guide pages regenerated | — |
| 7 | Done (this checkpoint) | Gotcha `offline-send-needs-a-local-authorization-proof` gets the Sprint 159 async boundary; `apps/mobile/claude.md` and `packages/claude.md` notes. No registry or CONTEXT change: no service contract changed. New suites are collected by gateway regression (77) and mobile Jest | — |
| 8 | Done (`7bc3665`, `c2badbe`) | **/code-review** (high, at `01dadb7`): 7 findings. 1 important fixed: a gateway without a saved enrollment kept no setup listener, so it couldn't be set up again; now it keeps setup up and opens no member listener, radio or pairing code. 5 nits fixed (the hello check counts saved setups so a failed setup write refuses nothing; an epoch mismatch says to prepare again; a stale check right after the socket opens; legacy takes no radio; the folder flush uses the folder's platform), each with a test. 1 older issue noted, not fixed: `LinkChannel.open` doesn't reject the handshake when the socket closes, so a refused link waits for the 15 s timeout (pre-existing, Sprint 158). **/security-review**: no findings. The pre-member reply holds only `community_id`, `gateway_device_id`, `epoch`, `region`, the two public keys and the backend signature; answering it adds no member and reaches no forwarding or radio; a second request is refused as "expected hello". New disclosure is the community UUID to a peer that completes the pinned link handshake, which the plan accepted. **/simplify** (4 angles): fixed one `requireEnrollment()` for four copies of the legacy refusal; one member-service test in `main`; the screen drops a failure from a stale attempt over Bluetooth too (`!stillCurrent()` beside `StaleRadioAttempt`) and shares one `startGateway`; test cleanups (openTestGateway in the Sprint 158 phone test, unused release key, double compress, `PreparedGatewayContext` type, `itPosix` via `hasPosixModes`). Recorded, not applied: one shared enrollment-digest helper in `packages/shared` for phone, gateway and server (touches the server's signer; follow-up); a shared hex-field reader; a test-only option in place of the win32 branch in `GatewayStateFolder` (Task 1a chose the platform rule; production refuses win32 in `main`); dropping `staleOr` (kept: transport tests assert the stale abort); the redundant pairing epoch check in `verifyGatewayEnrollment` (kept as defence); older private key-store copies in Sprint 158 tests. Efficiency: nothing worth changing. After the fixes: gateway regression 80/80, mobile regression 252/252, both `tsc` clean. **process-reviewer**: applied by hand at Task 9 (row below) | — |
| 9 | Done, `59585d0` | v11.133.1 (master v11.133.0). Type checks clean in mobile, gateway, shared and community-service; `npm test -- --force` 29/29; `pre-commit-check.sh` exit 0; pre-push 29/29 blocking; process-reviewer by hand PASS; PR #365 opened, CI green on all required jobs | Codex review (see *PR review*); merge only on the maintainer's word |

### Task 1 baseline (verified at `8b53469`, 2026-12-21)

- **Setup path:** `runGatewaySetup` (`apps/mobile/features/emergency-radio/gateway/client.ts:255`) → `EmergencyGateway.setup` (`packages/emergency-gateway/src/gateway.ts:247`). The setup verifies `signed_enrollment` against the pinned release key at `gateway.ts:280` (`gatewayEnrollmentMessage`, `packages/shared/src/emergency/proofs.ts:69`; the backend signs it at `services/community-service/src/services/emergencyPolicy.ts:388`). It then persists `Provisioned` at `gateway.ts:294` **without** the enrollment signature. Task 3 adds the signature, and the gateway's signing and encryption public keys come from its identity. A Sprint 158 `provisioned.json` has no proof, so it is the legacy variant that needs re-provisioning.
- **Member path:** screen `start` (`apps/mobile/app/emergency/index.tsx:429`; gateway at `:466`, reconnect at `:482`) → `adoptSession` (`apps/mobile/features/emergency-radio/sessionLifecycle.ts:96`) → `openGatewaySession` (`apps/mobile/features/emergency-radio/session.ts:119`) → `GatewayRadioTransport.open` (`client.ts:153`). The steps are: link handshake pinned to the QR fingerprint (`client.ts:94`), async proof signing (`client.ts:176`), then member hello (`client.ts:179`). On the gateway, `connection(member)` (`gateway.ts:196`) treats the first sealed message as hello (`gateway.ts:218`, `memberHello` at `:319`, "expected hello" at `:320`).
- **Freshness gap confirmed:** the screen's `selection.snapshot()` (`sessionLifecycle.ts:69`) is checked only in `adoptSession`, after `open` resolves. Nothing inside the transport checks it before hello.
- **Enrollment claims rebuildable on the phone from the prepared snapshot** (`apps/mobile/features/emergency-radio/prepared.ts:45`): community, epoch, admin keys (sort with `compareBytes` before `adminKeyBundleMessage`, as `provisioning/flows.ts:346` does), region (`policy.region_code`, `prepared.ts:178`) and the pinned release key. The gateway device ID and link fingerprint come from the pairing code (`gateway/pairing.ts:98`; gateway side `gateway.ts:189`), and the link fingerprint is already enforced by the handshake. Only the gateway's signing and encryption public keys must come in the reply, and the release signature binds them. No dependency, schema or HTTP change is needed.
- **Spec citations checked:** `gateway.ts:280`, `gateway.ts:320` and `client.ts:179` still hold. Graph impact (one run): ADR-114 via realizes, plus 7 scoped gotchas, including `offline-send-needs-a-local-authorization-proof` (the new async boundary goes there in Task 6/7).

### Tasks 2–4 (what was built)

- **Gateway** (`packages/emergency-gateway/src/gateway.ts`): setup saves the release-key signature it checked as `Provisioned.signedEnrollmentHex`. A member link must send `get_gateway_enrollment` once before hello; a hello without it is refused ("expected get_gateway_enrollment before hello", Codex PR round 1). The reply is `gateway_enrollment`, with community, gateway ID, epoch, region, the gateway's signing and encryption public keys and the signature, and nothing else. A test asserts the exact key set. The exchange opens nothing: a frame or a second request before hello gets "expected hello", and the request after hello gets "expected frame". A record without the proof (Sprint 158) refuses the enrollment, hello and the pairing code with "set up again". If the gateway is re-provisioned between the enrollment reply and hello, that hello is refused ("connect again").
- **Phone** (`apps/mobile/features/emergency-radio/gateway/client.ts`): `GatewayRadioTransport.open` now requires `prepared` (community, epoch, admin keys, pinned release key and region from the same `SessionInput`) and `stillCurrent` (the screen's `selection.snapshot()`). The order is: link handshake, then freshness check, then `get_gateway_enrollment` and `verifyGatewayEnrollment`, then freshness check, then async signing, then freshness check, then hello. A refused, wrong or unverifiable enrollment throws `GatewayNotApproved` before hello. A stale attempt throws `StaleRadioAttempt` and closes the link, and so does any failure that lands after the attempt went stale. The screen (`app/emergency/index.tsx`) shows no alert for `StaleRadioAttempt`. Direct Bluetooth is unchanged.
- **Tests:** the shared phone fixtures moved to `apps/mobile/tests/helpers/emergencyGateway.ts`, used by the Sprint 158 file and the new one. The wire boundary is asserted by counting the phone's writes: handshake (1), enrollment request (2), hello (3). Sign-out, account switch, community switch and epoch change are modelled with the screen's real `CommunitySelection` calls.

### Task 1a (Windows test portability)

- `GatewayStateFolder` (`packages/emergency-gateway/src/state.ts`) applies the mode-0700 and owner checks only where POSIX modes exist (`hasPosixModes`). `main()` now refuses to start on Windows before it opens any state (exit 78), so a Linux or macOS gateway is checked exactly as before and a Windows gateway never runs. The README and hardware guide say "Linux or macOS".
- In `sprint-158-gateway.test.ts`, the POSIX mode test is `itPosix`. New tests cover the per-platform constructor and the Windows refusal in `main`. Red evidence: without the source change, the suite fails to compile, because the new platform parameters don't exist.
- `sprint-158-emergency-schema.test.ts` normalizes CRLF at the read, since `.sql` has no eol rule. A new test shows that at least one mutation is a no-op on a CRLF copy without normalization, and that every mutation applies after it. An option for the maintainer, not done here: add `*.sql text eol=lf` to `.gitattributes`.

## PR review

| Round | Head | Verdict | Findings → fix and sweep |
|---|---|---|---|
| Codex 1 | `59585d0` | FAIL: 4 P1, 1 note | (1) The gateway still took a hello with no enrollment reply first: hello now requires the current enrollment reply on that link, a record without the saved proof still answers "set up again", and every gateway test that admits a member asks first (`memberLink` fixture; the wrong-proof test now asserts its own reason, so it can't pass on the order refusal); new hello-first refusal test. Sweep: README, `packages/claude.md`, ADR-114 decision 9 and the gateway header now say hello requires it; mobile tests use the real client, which always asks. (2) The CRLF test bypassed the reader: the CRLF copy now goes through `readMigration`, shown red with the normalization removed. (3) The loopback drill could hang on a failed assertion: `stop` destroys every accepted connection in `finally`, shown to report a forced failure in 3.5 s where the old drill timed out. Sweep: the gateway's own TCP test doesn't await `server.close`. (4) This handoff still put the PR ahead: State, Quick Start, Task 9 and this table updated. Note: `open` re-runs the freshness check after welcome; new test. |

## Dated waiting items

- Demo stories were expected to reach deletion around 2026-12-25 (measured 2026-12-17; not rechecked). Rotation needs the maintainer’s authorization.
- Dependabot #195/#196: fix shipped, closure unverified; SLA 2026-12-30.
- ADR-112 remains Accepted; verify deployment before marking Implemented.
- Sprint 157 and 158 remote branches were carried as not deleted: `feature/sprint-157-android-emergency-drill` is no longer advertised in the 2026-12-21 remote check; `feature/sprint-158-emergency-radio-drill` still exists. No deletion performed here.
- The /simplify findings at `8cdd6c6` await the maintainer’s pick. The outstanding queue-fill-by-enrolled-member issue remains a separate follow-up; neither is part of gateway approval acceptance.

## Sprint 158 persistent context (historical)

- Open bugs including BUG-137, BUG-138, BUG-142 and BUG-144 to BUG-148 remain in `docs/BUGS.md`; Sprint 158 does not silently claim them fixed. BUG-145 and BUG-147 concern reset/database safety outside this radio scope.
- The four Sprint 156 self-check notes remain in the [Sprint 156 merge record](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md). Sprint 157's `apps/mobile/utils/storage.ts` write-error swallowing (also used by sign-in storage) remains a follow-up unless the implementation changes it with separate evidence.
- `apps/mobile` release exclusion depends on `index.js` and `apps/mobile/tests/regression/emergency-drill-release.test.ts`. Mobile Jest discovers `tests/tdd/` in routine runs; shared Jest selects only source `__tests__` files; `.npmrc` disables lifecycle promotion. Community-service routine Jest cannot reach a DB; root CI integration selects only `tests/integration/*.integration.test.ts`. The gateway must join the pinned CI type-check, Jest/ts-jest and license/manifest-count rosters. The service DB role bypasses RLS, so emergency queries need explicit community predicates. Emergency people-bearing GETs must enter the person-field allowlist/inventory gate.
- The original handoff's waiting items and Sprint 157 merge record remain the historical source for deployment and hardware facts; no demo operation, alert closure or native acceptance was checked in this planning turn.

## Round 2 publication and validation

The maintainer pushed both docs-only planning commits from Windows with `--no-verify`; the remote review head was `99a7a880`. The push did not run pre-push checks. Separately, Claude Duet reported that all 29 pre-push tasks passed on Linux at baseline `903a905`; that evidence applies only to the baseline, not to the Windows pushes or the final planning commit.
