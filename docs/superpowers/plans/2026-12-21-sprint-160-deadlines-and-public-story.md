# Sprint 160 Implementation Plan

> Claude Duet: use superpowers:executing-plans after planning PASS. Codex reviews the pushed implementation. Follow sprint-planning Steps 5c–5f.

**Goal:** Clear the two expiring dependency exemptions and deliver a more human public story without coupling their release dates.

**Architecture:** Two independently reviewed PRs. Use the existing npm audit arbiter and landing generator. No data model or runtime feature changes.

## File map

- PR A: affected workspace manifests if required, root package-lock.json, security/audit-exemptions.json, and ADR-059 closeout if its recorded exemption state changes. Exact parent targets are determined in Task 2, not assumed.
- PR B: apps/landing/src/app and shared components for handwritten copy; docs/concepts, docs/guides, docs/adr, service CONTEXT sources or ARCHITECTURE.md only where their published text needs correction. Track the route dispositions and shot list in the PR review packet.

## Critical Implementation Notes

1. Ship the dependency fix independently of the editorial PR. Do not extend exemptions or change audit policy without a separate maintainer decision.
2. Resolve the actual parent/dependency chains; do not force incompatible major versions into existing consumers. Exact versions, provenance, license, compatibility and lock delta go to the maintainer before manifest/lock edits.
3. Review every published route; rewrite where it improves clarity. Preserve the founder's account, distinguish current behavior from aspirations, and edit source prose rather than generated landing data.
4. Keep production radio gates closed. No demo data mutation, publication, merge or deployment without the applicable maintainer authorization.

## Task 1: Confirm checkout and lock the deadline order

- [ ] Check live master and the Sprint 159 post-merge ref, confirm root/branch and ancestor per Step 5f, and preserve the Sprint 159 record. Use separate PR branches. Confirm version allocation against live master for each PR; do not reserve versions here. The round-1 draft (5b1e21f0) has parent a4a10d47, not 8d530969. PR A carries the Sprint 159 closeout by preserving the 8d530969 handoff as an archive and installing the current reviewed handoff; PR B must not overwrite it with an older copy. Verify the live review ref before pushing; cached 903a905 is an ancestor, so no force push is needed if that ref is unchanged.
- [ ] Recheck projected demo-story deletion around Dec 25 read-only; record freshness and obtain authorization before any rotation. Track Dec 30 verification of Dependabot #195/#196 separately from the fixes already shipped.

## Task 2: Prove compatible remediation (PR A)

- [ ] Reproduce current advisory coverage via the ADR-059 audit and identify every installed parent path with npm ls/npm explain. Check upstream metadata and candidates in a disposable checkout. Current exemption rationales name the Expo/xcode/simple-plist chain and frontend Jest/jsdom chain.
- [ ] Verify selected versions through a clean resolution and prove the actual Expo config/prebuild tooling and frontend jsdom test environment can load and run. If no compatible option is available, report options and expiry impact immediately; do not promise an exemption or wait on PR B.
- [ ] Evaluate reviewer leads, not approved changes: a scoped simple-plist → plist 6.0.1 override loaded through require(esm) in a disposable Node 22.24 check; prove clean Expo config/prebuild and supported Mac/native build environments (including EAS if used). For frontend, evaluate @jest/environment-jsdom-abstract with a compatible jsdom release resolving a patched parse5; verify all other parse5 parents as well. Check authoritative upstream metadata and resolved engines rather than treating the spike as a repository test.
- [ ] If PR A is not merge-ready by Dec 26, present the maintainer the measured fix options and, only if appropriate under ADR-059, a fresh time-boxed exemption with updated evidence and a separate decision. From Dec 28 UTC the expired registry fails the audit even on unrelated branches retaining it. Do not defer this decision behind the demo recheck or editorial work.
- [ ] Get maintainer approval of exact manifest/lock impact before applying.

## Task 3: Apply and verify PR A

- [ ] Apply the approved changes and remove only the resolved exemptions. Run strict npm ci, inspect the lock delta, execute node scripts/audit-exemptions.js with the final exemption file and verify both vulnerable paths are gone. Include baseline affected-path evidence so a skipped audit cannot count as a pass. Run the representative Expo and jsdom checks from Task 2 again on the final candidate.

## Task 4: Inventory the site (PR B; may start during PR A)

- [ ] Enumerate static routes and generated docs slugs from the landing build and compare to live navigation. For each rendered public page log audience, keep/edit/follow-up, inaccurate claims, source path, and one editorial recommendation. Include navigation/footer and metadata. For ADRs, reuse the Dec 11 accuracy audit for covered pages and cite it in keep/follow-up dispositions; uncovered routes still get reviewed. Preserve links and technical facts. No layout redesign.
- [ ] In the same packet outline a single demo journey for Sprint 161, giving each proposed screenshot a screen, role, action and caption claim to verify. Include only real features; no deck or production screenshots required for 160.

## Task 5: Revise priority public copy

- [ ] Rewrite visitor-facing copy across home, Principles, How it works, Research and Join where needed. Keep concrete examples, founder attribution, evidence links and clear calls to action. Correct high-impact published doc statements at their source, preserve ADR status and technical sections, and list deferred edits rather than claiming they shipped.
- [ ] Compare old and new render side by side. Add a before/after table of changed visitor copy to the PR B review packet for maintainer voice sign-off before merge. Check desktop/mobile readability, navigation and links, and ensure visitors can tell what Karmyq does, how to try it and what is only planned.

## Task 6: Document and verify carry-forward

- [ ] Regenerate and build the landing workspace for PR B; run its existing docs generation, ADR format and link checks as applicable. An ADR-059 edit in PR A also requires checking the sprint-151-adr-nav baseline and refreshing the affected baseline only if the amendment warrants it. For either PR, inspect tracked generated diffs and exclude unrelated build.json and CRLF-only trust-questions.json churn. Neither PR changes a service contract, so registry or integration tests are not added solely to satisfy a checklist.
- [ ] Run the Sprint 159 Windows gateway and community-service schema regression checks where dependencies are available. Keep the full dated waiting list in the handoff, and do not silently close the PR #364 decisions, radio follow-ups, ADR-112 or branch housekeeping. Keep native APK/IPA, in-app pairing-screen and physical radio evidence separately tracked; no activation.

## Task 7: Quality gates for each PR

- [ ] Run /simplify and record changes or justified notes.
- [ ] Run /code-review and resolve correctness findings.
- [ ] Run /security-review and resolve findings or record justified dismissals.
- [ ] Run the affected checks plus the blocking unit/regression gate. No speculative new tests for editorial-only changes; use existing checks and compare rendered output.

## Task 8: Final verification and cross-agent review for each PR

- [ ] Run type checks and npm test -- --force; run bash scripts/pre-commit-check.sh once for final verification, preserve hooks, and apply process-reviewer once to the complete branch diff before opening the PR.
- [ ] Use .github/pull_request_template.md; record exact head, command, exit, cache, platform and unavailable evidence in Validation and Review packet. Codex checks pushed diff and required CI at that SHA under Steps 5d–5f. PR B is not a condition of PR A review or merge.

## Task 9: Merge and verify deployment

- [ ] Only after maintainer authorization, use the repository deploy workflow, verify merge SHA and required workflows, then verify the affected surface independently. Record missing evidence explicitly; no demo data mutation. Archive the handoff and carry the editorial audit/shot list into Sprint 161.
