# Sprint 164 PR A: email that gets you back in

**Date**: 2027-01-02
**Outcome**: built, in review

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `feature/sprint-164-account-email` |
| **Base** | `origin/master` at `432bfd06` (v11.133.9, fetched 2027-01-02), through the planning branch head `f933a3ac` |
| **Active editor** | Claude |
| **Reviewer role** | Codex |
| **Owned paths** | the paths in the plan's file map, plus the gates and records that they touch |
| **Shared resources** | ADR-115 and the dependency lane for `nodemailer`, both given by the maintainer on 2027-01-02. Version: from live master at merge time. No demo data operation. |

## Links

- **Spec**: `docs/superpowers/specs/2026-12-31-sprint-164-a-account-email-design.md` (see *Changed while building*)
- **Plan**: `docs/superpowers/plans/2026-12-31-sprint-164-a-account-email.md`
- **Decision record**: `docs/adr/ADR-115-account-email-and-signing-out-everywhere.md`
- **Operator's page**: `docs/PRODUCTION_DEPLOYMENT.md`, "Email"
- **PR**: the open PR of this branch. Its Review packet and Validation ledger hold the rounds and the evidence.

## Quick Start

1. Confirm the checkout (sprint-planning Step 5f rule 1) and read the PR's Review packet.
2. Plan tasks 1 to 13 are done. **Next unchecked task**: 14, the review rounds (Step 5d). Then 15, merge and deploy.
3. Merge and deploy only on the maintainer's explicit word for this PR, one at a time, with the version from live master.

## Blockers and decisions

- **Email stays off after the merge** until the maintainer chooses a mail service and adds its settings on the server. Nothing waits for it.
- **Screen checks are on the demo after the deploy** (the maintainer has no local environment): forgot password while email is off, the account page, sign-out on a second device after a reset.
- **Decision**: a refusal by the mail server ends the promise of email only when it is about us (spec, *Changed while building*).
- **Found on the way**: BUG-158 (no match reminder ever went out) and BUG-159 (a replayed refresh token never ended the session), both fixed here.

## Verification references

See the PR's Validation ledger. What could not run in the builder's container: Docker image builds, the service tests' Docker container addresses (`sprint-133-pr-q-per-consumer-queues`, one case), a browser. CI runs the first two.
