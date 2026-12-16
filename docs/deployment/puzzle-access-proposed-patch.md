# Superseded puzzle table privilege proposal

## Do not apply

This proposal is retained only to explain why the earlier table-level grant
approach is unsafe. It is superseded by
[`puzzle-public-view-proposed-migration.md`](./puzzle-public-view-proposed-migration.md).

Table-level `SELECT` applies to every column, including `engine_verification`,
which contains `best_move_uci`. Revoking only `solution_moves` and
`explanation` does not protect that field. PostgreSQL column-level grants are
valid for invoker views; the corrected design uses them rather than granting
table-level access.
