# Sprint 162 — Community reliability

One PR. Codex plans → Duet reviews plan → Claude implements → Codex reviews implementation. Scope approved, plan review pending, no implementation started. Branch docs/sprint-162-community-reliability; local baseline 7a4aa4ab. Live remote freshness unverified.

## Quick Start

1. Read the [design](../../docs/superpowers/specs/2026-12-28-sprint-162-community-reliability-design.md) and [plan](../../docs/superpowers/plans/2026-12-28-sprint-162-community-reliability.md). Duet reviews the exact planning SHA under Steps 5c/5e: full rounds 1–2, P1-only thereafter, escalate remaining P1s after round 4.
2. After PASS, Claude starts fresh with superpowers:executing-plans or superpowers:subagent-driven-development. Verify checkout, base freshness, review SHA and diff scope under Step 5f; branch the single implementation PR with approved planning docs.
3. Checkpoint every three tasks at most and before long suites/review. Codex reviews exact pushed head and CI under Steps 5d–5f.

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

## Evidence and carry-forward

Graph impact not run successfully: KG loader MODULE_NOT_FOUND. Run after documented setup on concrete implementation paths. [Prior handoff snapshot](archive/2026-12-28-sprint-161-planning-baseline.md) preserves pending items; cached master includes #370 and #371, but live checks/deploy not verified here.
