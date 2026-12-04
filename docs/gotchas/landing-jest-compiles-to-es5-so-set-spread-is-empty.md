Landing jest (`apps/landing/jest.config.js`) passes ts-jest an inline `tsconfig` of only
`{ module: 'commonjs', moduleResolution: 'node' }`. With no `target` set, TypeScript compiles to ES5, and
`apps/landing/tsconfig.json` also says `"target": "es5"` with no `downlevelIteration`. In ES5 without
`downlevelIteration`, spreading a `Set`, a `Map` or an iterator (`[...someSet]`, `[...map.keys()]`) does not iterate:
it silently becomes `[]`. No error, no warning.

**Observed 2026-12-03** (Sprint 149 PR A, Task 10b): a scratch test in `apps/landing/tests/tdd/` that ran
`const spread = [...new Set([1, 2, 3])]; const viaFrom = Array.from(new Set([1, 2, 3]))` logged `[]` and `[1,2,3]`.

**Why it bites:** it applies to landing tests and to every root script they import (for example
`scripts/generate-docs.ts`). A both-way set comparison of two spread arrays compares `[]` with `[]` and is
vacuously green, so a gate can pass while checking nothing.

**Do instead:** use `Array.from(set)` / `Array.from(map.keys())` (or `forEach`) in anything landing tests compile.

**Check:** the entry's `verify` confirms the jest config still sets no `target`. If someone sets a modern target
there, this check fails, and the entry should be retired after re-running the scratch test above.
