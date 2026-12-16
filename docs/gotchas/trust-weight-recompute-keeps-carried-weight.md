# Trust weight recomputes keep carried weight

The live recompute adds carried_weight to the interaction contributions. The 20260525 and 20260605 migrations are tracked in the deploy ledger and replay only over CI seeds with no carried bonds. The backfill script inserts only new edges and never overwrites an existing one. The Sprint 155 regression gate checks active recomputes.
