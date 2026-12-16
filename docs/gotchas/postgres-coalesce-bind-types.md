# Type all-parameter PostgreSQL COALESCE arguments

When every argument to COALESCE is an untyped bind parameter, PostgreSQL resolves the expression to text, even in an integer INSERT column. Cast the parameters explicitly. The decay Settings regression checks those casts; disposable PostgreSQL integration proves the statement executes.
