`text.replace('*', value)` replaces only the first `*`, and it reads `$&`, `$1` and `$$` in `value`
as replacement patterns. When `value` comes from a file, an import path or any other input, CodeQL
reports `js/incomplete-sanitization` as a high alert, and the Code Scanning Gate (ADR-060) blocks the
PR. No local check runs CodeQL, so `npm test` and `pre-commit-check` pass and the failure shows only
after the push.

Observed in Sprint 152 (PR #354, CodeQL alert 687): the symbol scan in
`tests/knowledge-graph/symbols.js` built a tsconfig alias target with `target.replace('*', middle)`.
An import path holding `$&` would have resolved to the wrong file.

**What to do instead**

- To swap one marker for input text, slice around it: find the index, then join the text before,
  the value and the text after.
- To replace every match, use a regular expression with the `g` flag and a replacer function,
  `text.replace(/x/g, () => value)`, so the value is copied as written.
- A fixed replacement string with no `$` in it is fine.

The `verify` check watches the premise: if the CI workflow loses its Code Scanning Gate, revisit
this entry.
