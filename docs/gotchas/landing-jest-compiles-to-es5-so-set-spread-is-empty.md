Landing jest (`apps/landing/jest.config.js`) passes ts-jest an inline `tsconfig` of only
`{ module: 'commonjs', moduleResolution: 'node' }`, but ts-jest does not use that object alone. It finds
`apps/landing/tsconfig.json` with `ts.findConfigFile(rootDir)` and merges the inline options over it
(`node_modules/ts-jest/dist/legacy/config/config-set.js:509-533`, `_resolveTsConfig`). So the operative settings are
that file's `"target": "es5"` (no `downlevelIteration`) and `"isolatedModules": true`. The second puts ts-jest in
transpile-only mode, so the type error TS2802 ("can only be iterated with downlevelIteration") never surfaces.

In ES5 without `downlevelIteration`, iterating a `Set`, a `Map` or an iterator does not iterate. Both
`[...someSet]` / `[...map.keys()]` and `for (const x of someSet)` / `for (const [k, v] of someMap)` compile to an
indexed loop over `.length`, which is `undefined` on those objects: the spread silently becomes `[]` and the loop body
runs zero times. No error, no warning. (`for…of` over a real array is fine, and so are `.forEach` and `Array.from`.)

**Observed 2026-12-03** (Sprint 149 PR A, Task 10b): a scratch test that ran
`const spread = [...new Set([1, 2, 3])]; const viaFrom = Array.from(new Set([1, 2, 3]))` logged `[]` and `[1,2,3]`.
**Observed 2026-12-04** (final review): the BUG-115 dead-link gate looped `for (const base of real.concepts)` and
`for (const n of real.services)`, so 0 of 34 concept pages and 0 of 10 service `CONTEXT.md` files were checked while
its floors (`hrefs > 200`) were met by ADRs and guides alone. The corrected gate found 15 more dead links.

**Why it bites:** it applies to landing tests and to every root script they import (for example
`scripts/generate-docs.ts`). A both-way set comparison of two spread arrays compares `[]` with `[]` and is
vacuously green, and a floor assertion cannot notice a loop that never ran.

**Do instead:** use `Array.from(set)` / `Array.from(map.keys())` or `forEach` in anything landing tests compile, and
assert the exact count of what a loop iterated against an independent count (identity, not a floor).

**Check:** the entry's `verify` confirms `apps/landing/tsconfig.json` still sets `"target": "es5"`. If someone sets a
modern target (or `downlevelIteration`) there, this check fails; retire the entry after re-running the scratch test above.
