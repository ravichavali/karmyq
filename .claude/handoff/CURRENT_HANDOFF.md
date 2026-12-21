# Sprint 159 — Gateway readiness

**State:** Scope agreed; draft planning packet awaiting Claude Duet review. No implementation started.
**Base:** Sprint 158 merged in `903a905b`; the previous handoff is preserved in Git at that commit. Merge is not deployment or hardware evidence.

## Quick Start

1. Read the [design](../../docs/superpowers/specs/2026-12-21-sprint-159-gateway-readiness-design.md) and [plan](../../docs/superpowers/plans/2026-12-21-sprint-159-gateway-readiness.md). Do not start implementation before planning PASS.
2. Reuse the pushed sprint branch on the reviewed SHA. If creating it, base it on fresh origin/master, never stale local master. Do not push planning docs directly to master.
3. In a fresh implementation chat, invoke superpowers:executing-plans. Checkpoint at most every three tasks and before any long suite or review: commit and record task, SHA, evidence and waiting point.
4. Codex builds planning; Claude Duet reviews. Claude Duet builds implementation; Codex reviews. Swap builder and reviewer after three unresolved rounds of either cycle. See plan for stop rules.

## Goal

Verify gateway approval before member hello and complete software acceptance without hardware. Physical acceptance may be months out; no acquisition, deploy or production activation is in scope.

## Critical implementation notes

1. Keep production gates off. Use generated identities and disposable services; do not use demo data.
2. Authenticate the gateway before sending member hello or member data. Verify backend enrollment against the prepared release-key pin and expected community, epoch, gateway identity, link fingerprint, admin bundle and region. Reuse the existing enrollment format and signing primitives rather than designing new cryptography.
3. Fail closed on missing or invalid enrollment and incompatible saved state. Require re-provisioning where legacy records lack the proof; never fall back to unauthenticated pairing.
4. Report software, native artifact and physical results separately. Hardware is not a Sprint 159 exit criterion; activation remains blocked pending physical acceptance and maintainer approval.

## Carry-forward

Physical direct BLE and gateway tests, release APK/IPA evidence, and activation stay pending. Verify deployment, CodeQL and Dependabot state independently rather than inferring it from merge. Do not change demo data.

## Planning review

Round 1 pending; no review PASS yet.

## Sprint 158 persistent context (historical)

- Open bugs including BUG-137, BUG-138, BUG-142 and BUG-144 to BUG-148 remain in `docs/BUGS.md`; Sprint 158 does not silently claim them fixed. BUG-145 and BUG-147 concern reset/database safety outside this radio scope.
- The four Sprint 156 self-check notes remain in the [Sprint 156 merge record](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md). Sprint 157's `apps/mobile/utils/storage.ts` write-error swallowing (also used by sign-in storage) remains a follow-up unless the implementation changes it with separate evidence.
- `apps/mobile` release exclusion depends on `index.js` and `apps/mobile/tests/regression/emergency-drill-release.test.ts`. Mobile Jest discovers `tests/tdd/` in routine runs; shared Jest selects only source `__tests__` files; `.npmrc` disables lifecycle promotion. Community-service routine Jest cannot reach a DB; root CI integration selects only `tests/integration/*.integration.test.ts`. The gateway must join the pinned CI type-check, Jest/ts-jest and license/manifest-count rosters. The service DB role bypasses RLS, so emergency queries need explicit community predicates. Emergency people-bearing GETs must enter the person-field allowlist/inventory gate.
- The original handoff's waiting items and Sprint 157 merge record remain the historical source for deployment and hardware facts; no demo operation, alert closure or native acceptance was checked in this planning turn.
