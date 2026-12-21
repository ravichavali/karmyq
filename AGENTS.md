# AGENTS.md — Cross-agent entry point

Start with the [Session Bootstrap](claude.md#-session-bootstrap-do-this-before-any-work-in-order)
in [claude.md](claude.md), the canonical Karmyq workflow. It routes you to the active handoff,
Setup, local context, and verification rules. Follow it before editing.

If your client has not loaded Superpowers but it is installed, first read `using-superpowers/SKILL.md` under `~/.claude/plugins/cache/claude-plugins-official/superpowers/*/skills/`; it sets the 1% threshold and links `references/codex-tools.md`.
For cross-agent reviews, use [Steps 5c–5e](.claude/skills/sprint-planning/SKILL.md#step-5c-cross-agent-planning-review-loop)
of the sprint-planning skill; for planning and building, also follow [Step 5f](.claude/skills/sprint-planning/SKILL.md#step-5f-keep-the-build-from-churning)
(confirm the checkout, plan async state, pause after two failures on one invariant, review packet on the PR).
