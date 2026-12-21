`apps/landing/src/data/docs/` — including `nav.json` — is **build output**. A hand edit survives
until the next `npm test` or landing `build` (both run `generate-docs`), then vanishes.

To add a concept page:

1. Write `docs/concepts/<slug>.md`.
2. Add the slug to **`CONCEPT_ORDER`** (reading order) **and** to **`whyKarmyq`** or **`howItWorks`**
   (nav placement) in `scripts/generate-docs.ts`.
3. Regenerate, then verify the produced page and nav entry.

To add a public user guide, write `docs/guides/<slug>.md` and register its file base in `GUIDE_ORDER`
and, when the public URL differs, `GUIDE_SLUGS` in `scripts/lib/doc-routes.js`. `scripts/generate-docs.ts`
imports those lists; its old guide-list location is no longer the source. A developer-only guide need not
appear in the public route list.

To add an **ADR**, the nav list is a different one: write `docs/adr/ADR-{NNN}-{slug}.md`, index it
in `docs/adr/README.md` and declare Nav group and Nav order using `docs/adr/nav-groups.json`.
A new ADR also changes the live ADR menu, so add it in the same PR to the expected menu in
`tests/regression/sprint-151-adr-nav.test.ts`, at the place its Nav group and Nav order put it (Sprint 157 missed this
until the full suite ran).
Add the ADR's `.realizes.json` link file; amend the link file when changing an existing ADR's scope.

Missing any of these lists fails the doc-context drift gate.

⚠️ Do not record this as "grep-verify nav.json after every edit". That is the symptom's workaround,
and stating it that way has already caused one wrong instruction to be written into a design spec.
The file reverts *because it is generated*; the fix is always at the source.
