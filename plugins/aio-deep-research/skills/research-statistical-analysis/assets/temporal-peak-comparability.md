# Temporal peak comparability

Compare peak offsets only on declared windows and measurement meanings. A changed meaning code or unequal coverage blocks a common cutoff; report series-specific results instead. Deletion ranges are sensitivity summaries, not confidence intervals.

## Recurrence and delete-one-cycle

Compare like months within each series across three cycles. The recurring median-profile peaks in east and west are months `3` and `5`, whereas the separately measured east proxy peaks at month `4`. The isolated east surge in cycle 2 makes its all-cycle mean peak at month `5`; do not label it recurring. Report leave-one-cycle-out mean-peak ranges `[3, 5]` and `[4, 5]`. The observation windows differ, and `visits-v1` and `requests-v2` measure different things; the common cutoff is withheld.

## Regional delete-one-point

In the separate [regional offset fixture](catalog-score-and-regional-replays.md), flag an interior maximum at least 10 units above both immediate neighbors as isolated. Report the range of peak offsets after deleting one point at a time. This is not the complete-cycle deletion comparison above; each window and meaning must still pass the common-cutoff gate.
