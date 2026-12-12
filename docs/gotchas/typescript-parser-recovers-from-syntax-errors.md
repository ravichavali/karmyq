The TypeScript parser never throws on bad syntax. `ts.createSourceFile` recovers and returns a tree,
and `ts.parseConfigFileTextToJson` returns `{ config, error }` with a partial `config`. Code that only
catches an exception treats a broken file as valid and reads imports, declarations or aliases out of
text that TypeScript could not parse.

Observed in Sprint 152 (PR #354, Codex round 2): the symbol scan's `try`/`catch` around its analysis
never fired, so an importer with a syntax error still counted as a reference, and a malformed
tsconfig or shared manifest was skipped with no coverage note.

**What to do instead**

- After `ts.createSourceFile`, treat a non-empty `source.parseDiagnostics` as a parse failure (as
  `events.js` and the demo manifest reader in `documents.js` do).
- After `ts.parseConfigFileTextToJson`, check `error`, and check that `config` is an object.
- After `JSON.parse`, check the value's type before reading fields from it.

The `verify` check watches the premise: if the symbol scan stops checking `parseDiagnostics`,
revisit this entry.
