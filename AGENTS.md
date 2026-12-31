# AGENTS.md — Cross-agent entry point

Start with the [Session Bootstrap](claude.md#-session-bootstrap-do-this-before-any-work-in-order)
in [claude.md](claude.md), the canonical Karmyq workflow. It routes you to the active handoff,
Setup, local context, and verification rules. Follow it before editing.

If your client has not loaded Superpowers but it is installed, first read `using-superpowers/SKILL.md` under `~/.claude/plugins/cache/claude-plugins-official/superpowers/*/skills/`; it sets the 1% threshold and links `references/codex-tools.md`.
For cross-agent reviews and the build, use [Steps 5c–5f](.claude/skills/sprint-planning/SKILL.md#step-5c-cross-agent-planning-review-loop)
of the sprint-planning skill.

## Code Review Rules

For GitHub PR reviews, apply [Step 5d](.claude/skills/sprint-planning/SKILL.md#step-5d-cross-agent-pr-review-loop). A P1 blocks a merge: a false record, wrong behavior, a test or gate that misses its named fault, a missing required process step, scope drift, or a secret. Accurate wording preferences, nearby citations, untouched master bugs and extra-test ideas are notes.

- People data and full community settings leave a service only for the caller's live role; use a live membership lookup and a server-side projection. The curated public configuration listing keeps its existing public/hybrid audience.
- A write depending on a row holds that row's lock from check to commit; use one transaction for the decision and write.
- Async work commits only for the account, community and panel that asked; check the current scope before applying every completion.
- A test or gate must fail on the fault it names; prove the red case against the real arbiter.
- A record must be true of the code; verify claims in source and update the record with the change.
