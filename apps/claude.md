# Apps Directory

Three workspaces. **Each has its own detail file — read that one for the app you're touching:**

| App | Port | Stack | Local context |
|---|---|---|---|
| `frontend/` | 3000 | Next.js 16, Pages Router, Tailwind v4 | [frontend/claude.md](frontend/claude.md) |
| `landing/` | 3100 | Next.js, App Router — public site + docs | this file, below |
| `mobile/` | — | React Native + Expo SDK 57 | [mobile/claude.md](mobile/claude.md) |

This file covers only what's shared or otherwise homeless.

---

## Shared patterns across the apps

- **Per-service API clients, not one instance.** Both `frontend` and `mobile` build one axios
  client per backend service via a `createClient(baseURL)` factory, because each service has its
  own origin/port. Reach for the existing service module before adding a client.
- **JWT payload field is `communities`**, never `communityMemberships`. The wrong name is always
  `undefined`, which reads as "no membership" and 403s. Claims are login-time snapshots and role
  *hints* only — the server re-derives membership on every authorization decision.
- **Test tiers** are the same everywhere: `tests/{unit,regression}` block, `tests/tdd` is WIP and
  auto-promotes, `tests/integration` needs a DB. New work starts in `tests/tdd/`.
- Shared types come from `@karmyq/shared` — declare it in the app's own `package.json`; hoisting
  is not a contract.

## `landing/` — the public site and docs portal

Sprint 128 PR B raises the Next.js minimum to 15.5.24 alongside the frontend security patch.
The landing site retains `output: 'export'` and unoptimized images (`landing/next.config.js`);
verify its static production build with the patched runtime. ADR-059 records the shared
Sharp, XML and YAML dependency remediation.

```
src/app/         App Router pages
src/components/
src/data/docs/   nav.json + api/architecture/build/concepts/services JSON + concepts/ guides/ services/
src/lib/
```

```bash
cd apps/landing
npm run dev            # http://localhost:3100
npm run generate-docs  # tsx ../../scripts/generate-docs.ts
npm run build          # build runs generate-docs first, then next build
```

⚠️ **`build` regenerates `src/data/docs/` (so does `npm test` whenever Turbo re-runs `karmyq-landing#build`,
i.e. after its inputs changed), so running the full test/build suite can leave that directory dirty** with
timestamp and HEAD-sha churn. The `docs-generation` test itself generates into a scratch directory
(`KARMYQ_DOCS_OUT_DIR`) and leaves the tracked copy alone. Revert the noise before committing, or it
lands in an unrelated diff.

⚠️ **The landing tests read repo-root sources** (`docs/adr/`, `docs/guides/`, service `CONTEXT.md`,
`scripts/generate-docs.ts`). For that reason `turbo.json` never caches `karmyq-landing#test`, and
`karmyq-landing#build` lists those sources as `$TURBO_ROOT$` inputs. If the generator starts reading
a new root path, add it there too; `tests/regression/sprint-122-turbo-test-inputs.test.ts` checks the
list against Turbo's dry run.

⚠️ **`src/data/docs/` is GENERATED — `nav.json` included.** The landing `build` regenerates it
(`build` is `npm run generate-docs && next build --webpack`; never re-add a `prebuild`, because `.npmrc`
`ignore-scripts=true` skips it, BUG-054) and any hand edit is lost; a regeneration can also drop an entry you added by hand. Fix the
source lists in `scripts/generate-docs.ts` instead.

**Authoring docs** — author the SOURCE, never `src/data/docs/`:
- **Concept / User Guide** — write `docs/concepts/<slug>.md` or `docs/guides/<slug>.md`. Concept
  ordering uses `CONCEPT_ORDER` and `whyKarmyq` / `howItWorks` in `scripts/generate-docs.ts`;
  guide ordering and public slugs use `GUIDE_ORDER` / `GUIDE_SLUGS` in `scripts/lib/doc-routes.js`.
  Register the new public page in its actual list and regenerate. Missing registration fails the drift gate.
- **ADR** — write `docs/adr/ADR-{NNN}-{slug}.md`, index it in `docs/adr/README.md`, **and add the
  navigation metadata using **Nav group** and **Nav order** from `docs/adr/nav-groups.json`, then regenerate. ⚠️ `apps/landing/src/data/docs/` is gitignored but ~122 of its files are
  tracked, so a newly generated page is invisible to `git status` and needs `git add -f`.
  **Shape (ADR-107):** start from `docs/adr/template.md`: `# ADR-NNN: Title`, the metadata lines, then exactly two
  `##` sections, `## In plain words` (100 to 250 words, hard cap 300, no headings/code/tables) and `## For builders`
  (every technical section nested at `###` or deeper). A blocking format gate judges it through the same renderer the
  site uses (`apps/landing/scripts/render-markdown.mjs`); `node scripts/readability-check.js <file>` warns on
  sentences over 25 words and unexplained acronyms. The site shows the plain section first and *For builders* in a
  closed `<details>`.
- **Links** — write ordinary relative markdown links in ADRs, guides, service docs and `ARCHITECTURE.md`.
  `rewriteDocLinks` in `scripts/generate-docs.ts` rewrites them (BUG-115): an ADR becomes `/docs/concepts/<slug>`,
  a published guide, service doc or the architecture page becomes its own page, and any other repo path becomes a
  GitHub blob link on master. The site renders an ADR's metadata, plain and builders sections as three separate
  documents, so a reference-style link (`[text][label]`) only works when its definition sits in the same section.
  Prefer inline links. The blocking ADR format gate fails a record whose links change when its sections render
  separately; `splitAdr` copies nothing between sections. A new dead link in any of those sources (ADRs, guides, concept pages, service `CONTEXT.md`, `ARCHITECTURE.md`) fails `apps/landing/tests/regression/sprint-149-doc-links.test.ts`; the known
  dead links are inventoried in `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`, which must match exactly.
  A GitHub blob link is dead unless git tracks that exact path (`git ls-files`): GitHub is case-sensitive, and on a
  Windows checkout the root file can sit on disk as `CLAUDE.md` while git tracks `claude.md`.

The landing site calls the API **cross-origin**, so it needs an absolute `karmyq.com/api` base and
the origin present in the backend's `ALLOWED_ORIGINS` — a relative path works locally and breaks in
production.
