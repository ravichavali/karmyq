# Sprint 159: Gateway Readiness Implementation Plan

**Status:** Planning PASS at `99a7a880`; ready to execute, starting with the separate Task 0 PR. **no-deploy**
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

0. **Review the process changes first.** Before feature work, create a separate branch from fresh origin/master and open a small standalone PR for this task; do not put the process changes on the gateway branch. Prepare a small change beside Steps 5c–5e in `.claude/skills/sprint-planning/SKILL.md`, in `AGENTS.md`, `claude.md`, and `.github/pull_request_template.md` for the maintainer’s review. Keep it to four rules:
   - Confirm the intended checkout before implementation. If misrooted, load repo instructions and handoff explicitly, verify the required skills work there, and record unavailable checks and where they will run. Record the platform where the hooks pass.
   - For async work that can outlive state, require a design section naming the owner, sign-out/account-switch/offline behavior, tests proving stale work cannot commit, and an environment for any screen checks the remote runner cannot do.
   - After two failed reviews of the same invariant, pause patching for a short design review; rewrite only if the design cannot cleanly enforce it.
   - Put the plan, exact SHA, findings and validation on the PR so the reviewer needs no maintainer relay.

   Keep the current Steps 5c–5e caps. A role swap after three unresolved rounds is only a proposal for the maintainer to accept or drop; it is not part of this plan’s execution rules.

1. **Establish the baseline.** Reuse the sprint branch. Verify the pairing call chain, all enrollment claims and their canonical encoding, existing record variants, and both setup/member paths on the current base. Read local context and gotchas, run graph impact once on actual implementation paths, and record any moved citations. No dependency, schema or HTTP API change is expected.
   **Task 1a — Windows test portability.** Before feature work on the gateway branch, cover the existing gateway state folder-mode test (state.ts:22; shared by gateway and mobile fixtures) and community-service schema negative fixture on win32. Make each assertion pass portably or explicitly skip only the platform-inapplicable assertion. Keep the POSIX mode check and its negative test on POSIX; normalize the schema fixture’s line endings if that preserves its negative case. Record targeted win32 and POSIX evidence separately; never relax production permissions to make tests green.
2. **Write pairing regression tests first.** Read `tests/claude.md`; use the changed workspace's `tests/tdd/` where selected and prove discovery in the actual runner. Red case: a link without approved enrollment reaches member hello. Positive control: an approved link reaches member hello. Cover mismatched prepared context and legacy state. Hold enrollment pending, then independently sign out, switch accounts, switch communities or change epoch: each must close the link without writing member hello or publishing a session. A still-current attempt must succeed. Assert the outbound boundary rather than just the error message.
3. **Retain proof and present it on the link.** Gateway retains the checked enrollment when provisioning succeeds and supplies it through the new gateway-authenticated pre-hello get_gateway_enrollment / gateway_enrollment exchange. No compatibility route for the undeployed old protocol. No member operations before hello. Persist consistently across restart; old state without proof requires re-provisioning. Confirm setup still works independently of the member gate.
4. **Verify before member hello.** Mobile verifies the proof using trusted prepared context and binds it to the connected identity, not just values advertised by the gateway. Reject before sending member credentials or traffic and close the refused link. Use one immutable prepared snapshot. Re-run the existing freshness check inside open after enrollment verification and after async signing, immediately before hello; stale attempts close with no hello or published session. (Implementation, Codex PR rounds 1–2: a check after welcome also closes an attempt that went stale while the welcome was pending; its hello was already sent and cannot be taken back, so that case closes the link and publishes no session.) Check reconnect and unchanged direct Bluetooth paths. Record on-device checks as pending for the Mac/Xcode iOS and Android SDK physical-device benches.
5. **Run a software drill.** Exercise the real mobile/gateway protocol implementations with generated identity fixtures and simulated transport. Record approved pairing, refusal without member traffic, and restart behavior. Keep synthetic evidence separate from physical acceptance.
6. **Update guides and decision record.** Update the two guides and ADR named in the spec; regenerate affected landing docs. Document mid-epoch offline revocation limits, epoch rotation and preparation refresh in the member guide. Leave the physical test matrix pending and include prerequisites, steps and evidence to collect. Do not schedule purchases or activation.
7. **Update context and test inventory.** Update affected CONTEXT/README entries; change the registry only if the documented service contract changes. Verify focused suites are collected by the expected runners; no new DB integration test is planned unless a DB boundary changes.
8. **Run the quality gates.** Record focused TDD and full test evidence. Run /simplify and verify findings are resolved or recorded; run /code-review and verify correctness findings are closed; run /security-review and verify enrollment ordering, failure behavior and unchanged gates. Review the accepted pre-member LAN disclosure: verify the reply contains only the expected public enrollment, no private or member data, and grants no member operations. Run process-reviewer once on the full branch diff.
9. **Final verification and PR.** From Linux (or verified macOS), with hooks enabled, run type checks, `npm test -- --force` and /pre-commit-check once. Keep hooks enabled. Open the PR using `.github/pull_request_template.md`, recording head SHA, results and limitations in the Validation ledger. Review the pushed head and required CI jobs. No deploy or activation in this sprint.

## Review roles

Codex builds the plan; Claude Duet reviews it. Claude Duet implements; Codex reviews. Apply existing Steps 5c–5e, including their distinct planning and PR stop rules. Record scope sweeps and exact review SHAs on the PR. A PASS is not merge authorization.
