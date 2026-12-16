# Sprint 156: Safe, trustworthy verification — Design Spec

**Date:** 2026-12-16
**Status:** Scope approved; design pending Claude review
**Base:** Sprint 155, v11.129.0 at 46e2ca0b; target v11.130.0, re-derive at release
**Branch:** feature/sprint-156-verification-reliability

## Overview

Developers should be able to push without risking development data, and see which check failed when verification blocks them. CI should reject a missing required suite rather than infer coverage from a green runner exit.

Fix BUG-139–141 and take two items from [portable process CI follow-ups](../../IDEAS.md#2026-12-14-skill-idea--portable-process-ci-follow-ups): pre-commit failure reporting and proof that named CI suites executed.

**Core principle:** A destructive test needs an explicitly isolated target; a reported pass needs execution evidence.

## Current state

- [The hook](../../../.husky/pre-push#L93) invokes the TDD tier. [Root Jest setup](../../../tests/setup.ts#L54) supplies a development database fallback before the [reset suite](../../../tests/tdd/sprint-117-demo-reset.integration.test.ts#L44) resolves its target. [CI also invokes the reset directly](../../../.github/workflows/ci.yml#L358). Do not reproduce against shared data.
- [The root TS project](../../../tests/tsconfig.json) includes all TypeScript beneath it; [CI's workspace type checks](../../../.github/workflows/ci.yml#L74) omit it. Re-baseline the diagnostic count, not the historical count in BUG-139.
- [Landing guard cleanup](../../../apps/landing/tests/regression/docs-generation.test.ts#L86) uses a single recursive removal; BUG-141 records an intermittent EPERM, not a deterministic repro.
- [Pre-commit reporting](../../../scripts/pre-commit-check.sh#L120) prints a capped match list. Passing lines can crowd out useful diagnostics.

## Design

1. **Database boundary:** Remove database-bound reset coverage from ordinary TDD discovery, preserving dedicated CI and explicit local execution. Inventory DB-dependent TDD siblings and keep ordinary pre-push TDD DB-free. The reset entry point must validate a dedicated target before any connection or mutating fixture and use the same validated target for fixture and reset pools. Missing/invalid targets must fail explicit runs, not pass by skipping. Do not trust generic DATABASE_URL, dotenv, a port, or an arbitrary opt-in flag as proof. Bind execution to a disposable harness and its per-run DB identity/credentials with no permission on dev/demo. Preserve reset behavior coverage, not the production reset command's fixture stubs as a substitute for isolation.
2. **Types:** Keep current source coverage. If separately installed E2E/load projects need their own TS project, type-check those sources in their owning project too, not by excluding them and declaring success. Fix errors at their source without disabling strictness or replacing types with casts. Wire equivalent local and CI checks.
3. **Windows cleanup:** Preserve the scratch directory outside the allowed output root and the assertion that the sentinel survives. Bound retries for transient Windows deletion errors on the exact generated path only. Surface persistent errors with context and do not overwrite the primary assertion failure.
4. **Failure reporting:** Keep existing exit/status semantics and staged-tree checks. On failure identify the failing task/suite and show diagnostic context rather than a cap on generic “failed” matches. Preserve the complete failed run output if focused extraction cannot identify a failure.
5. **Named CI suite evidence:** Guard the dedicated reset suite and the two explicitly named landing regression suites (ci.yml:284); normal wildcard discovery is not a new exhaustive inventory. Reuse the actual runner selection for expected suite paths; validate a fresh machine-readable result from the same invocation, including exact normalized file identity and at least one executed test per expected suite. Missing/malformed, wrong file, skipped-only or stale results fail. Keep Jest failures blocking independently. Do not change CI security, deployment or required jobs.

## Data model and API

No schema, production data, API, event, or product UI changes. No dependency upgrades, demo data operations, SQL-wide bind checker (BUG-142), community settings fixes, or general handoff automation.

## Acceptance

- Default TDD and direct generic Jest cannot acquire an unsafe reset target; explicit execution without a verified disposable target fails before connection. Dedicated CI runs real reset assertions against an isolated database.
- Root test code type-checks locally and in CI without losing E2E/TDD coverage.
- Landing sentinel test still detects unsafe output deletion; Windows repeated runs clean up, and persistent deletion errors fail visibly.
- A failed suite is visible even after abundant passing output; wrapper exit behavior remains correct.
- Removing or skipping an intended named suite turns the CI check red even when other suites pass.
- Contributor docs explain commands, isolation, and failure evidence. Claude reviews the spec/plan before implementing; Codex reviews the PR. Maintainer controls merge/deploy.

## Critical implementation notes

- Never exercise a reset on developer, demo, or production data, even to prove the red case. Use a DB-free negative check and a disposable positive fixture.
- Keep broad TDD, explicit destructive integration and blocking integration selection distinct; a rename is not coverage unless CI still executes the suite.
- Evidence checks fail closed and consume current runner output, not a second handwritten suite map. Do not use origin/master inside regression tests running in PR CI.
- Pending verification is not a pass: capture exact commands, suite evidence and platform in the PR Validation ledger.

## Planning review

Round 1 pending (Claude, after the Dec 17 5 PM Pacific renewal). No implementation or approval inferred from this document.
