# Sprint 159: Gateway Readiness Implementation Plan

**Status:** Pending planning review. **no-deploy**
**Goal:** Prove authenticated gateway pairing in software without waiting for equipment.
**Architecture:** Reuse Sprint 158 backend enrollment and bind it to the local gateway link before mobile member authentication. Preserve production gating.
**Tech stack:** See repository [System Architecture](../../../claude.md#system-architecture). Use the executing-plans workflow in a fresh implementation chat.

## File map

- Gateway setup, persistence and local link: `packages/emergency-gateway/src/gateway.ts` and its existing persistence/link modules.
- Mobile member pairing: `apps/mobile/features/emergency-radio/gateway/client.ts` and its existing prepared-context caller.
- Tests: affected workspace test tiers; see Task 2.
- Docs: hardware and member guides, ADR-114, affected landing docs and handoff.

## Critical implementation notes

1. Keep production gates off. Use generated identities and disposable services; do not use demo data.
2. Authenticate the gateway before sending member hello or member data. Verify backend enrollment against the prepared release-key pin and expected community, epoch, gateway identity, link fingerprint, admin bundle and region. Reuse the existing enrollment format and signing primitives rather than designing new cryptography.
3. Fail closed on missing or invalid enrollment and incompatible saved state. Require re-provisioning where legacy records lack the proof; never fall back to unauthenticated pairing.
4. Report software, native artifact and physical results separately. Hardware is not a Sprint 159 exit criterion; activation remains blocked pending physical acceptance and maintainer approval.

## Tasks

1. **Establish the baseline.** Reuse the sprint branch. Verify the pairing call chain, all enrollment claims and their canonical encoding, existing record variants, and both setup/member paths on the current base. Read local context and gotchas, run graph impact once on actual implementation paths, and record any moved citations. No dependency, schema or HTTP API change is expected.
2. **Write pairing regression tests first.** Read `tests/claude.md`; use the changed workspace's `tests/tdd/` where selected and prove discovery in the actual runner. Red case: a link without approved enrollment reaches member hello. Positive control: an approved link reaches member hello. Cover mismatched prepared context and legacy state. Assert the outbound boundary rather than just the error message.
3. **Retain proof and present it on the link.** Gateway retains the checked enrollment when provisioning succeeds and supplies it before member hello on the authenticated link. Persist consistently across restart; old state without proof requires re-provisioning. Confirm setup still works independently of the member gate.
4. **Verify before member hello.** Mobile verifies the proof using trusted prepared context and binds it to the connected identity, not just values advertised by the gateway. Reject before sending member credentials or traffic and close the refused link. Check reconnect and unchanged direct Bluetooth paths.
5. **Run a software drill.** Exercise the real mobile/gateway protocol implementations with generated identity fixtures and simulated transport. Record approved pairing, refusal without member traffic, and restart behavior. Keep synthetic evidence separate from physical acceptance.
6. **Update guides and decision record.** Update the two guides and ADR named in the spec; regenerate affected landing docs. Leave the physical test matrix pending and include prerequisites, steps and evidence to collect. Do not schedule purchases or activation.
7. **Update context and test inventory.** Update affected CONTEXT/README entries; change the registry only if the documented service contract changes. Verify focused suites are collected by the expected runners; no new DB integration test is planned unless a DB boundary changes.
8. **Run the quality gates.** Record focused TDD and full test evidence. Run /simplify and verify findings are resolved or recorded; run /code-review and verify correctness findings are closed; run /security-review and verify enrollment ordering, failure behavior and unchanged gates. Run process-reviewer once on the full branch diff.
9. **Final verification and PR.** Run type checks, `npm test -- --force` and /pre-commit-check once. Keep hooks enabled. Open the PR using `.github/pull_request_template.md`, recording head SHA, results and limitations in the Validation ledger. Review the pushed head and required CI jobs. No deploy or activation in this sprint.

## Review roles

Codex builds the planning packet; Claude Duet reviews. Claude Duet builds implementation; Codex reviews. If three rounds complete without PASS in either cycle, swap roles for that cycle; the new builder owns the next revision and the former builder reviews it. The role swap takes precedence over escalation at round 3. Apply the P1-only stop rules from Steps 5c–5e; escalate unresolved P1s after round 4, not a fifth round. Record scope sweeps and exact review SHAs. A PASS is not merge authorization.
