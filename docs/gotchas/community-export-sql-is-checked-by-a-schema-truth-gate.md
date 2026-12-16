# community-service `export.ts` SQL is parsed by a schema-truth gate

`services/community-service/tests/regression/sprint-134-export-schema-truth.test.ts` is a blocking regression. It
reads the SQL of every `pool.query` call in `src/routes/export.ts` as text. It checks every table and column against
`infrastructure/postgres/init.sql` (`:6-13`). It was added for BUG-063: the export routes used wrong table names, and
tests that mocked `pool.query` hid it.

The gate's parser is simple on purpose. Two habits that are valid SQL fail it:

- **A bare column in a joined query.** Once a query has a `JOIN`, the gate rejects every unqualified name that is a
  column ("unqualified column ... in a joined query"). An unambiguous column fails too.
- **`JOIN ... USING (col)`.** `USING` is not in the gate's keyword list (`:23-27`), so the gate reads it as a table
  name ("unqualified table USING"). The bare `col` inside the parentheses then fails the first rule.

Two more constraints:

- **Inline SQL only.** Each query must be an inline template literal passed to `pool.query`. A query held in a
  variable, a quoted string or another client's `.query(` is reported as unscannable (`:48-52`, `:127`).
- **Schema from `init.sql`.** `init.sql` is generated from the migrations. The gate does not know a column that a
  new migration adds until `init.sql` is regenerated.

## What happened

Sprint 155 Task 4 (`3add650b`) added `LEFT JOIN communities.community_configs cc USING (community_id)` to the settings
export and left five `communities.settings` columns bare. The gate reported seven problems.

The fix (`86e0535d`, Sprint 155 spec, implementation correction C6) qualified the five columns with the `settings`
alias. It also changed the join to `ON cc.community_id = settings.community_id`. PostgreSQL names a qualified column
by its column name, so the export's keys did not change.

## What to do

In `export.ts`, qualify every column of a joined query with its table alias, and join with `ON`. Keep each query
inline in a `pool.query` template literal.

Run the gate before you commit. Its path is relative to the workspace; a repository-root path finds no tests:

```
npm exec --workspace=karmyq-community-service -- jest --runInBand --runTestsByPath tests/regression/sprint-134-export-schema-truth.test.ts
```
