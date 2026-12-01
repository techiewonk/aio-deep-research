# Capacity-one queue replay

## Events and replications

`traceDesk` uses the [fixed `singleDeskQueue` schedule](offline-experiment-receipts.md#reconcile-a-computational-schedule-or-handoff) to emit arrivals, starts, and departures. At a tied tick, emit departures first, arrivals in declared tie order next, and starts last. Measure maximum occupancy (including the customer in service) and maximum waiting after all events at a tick settle.

In the independently calculated three-arrival example, arrivals at ticks 0, 1, and 3 with service durations 4, 2, and 1 yield departures at 4, 6, and 7; waits of 0, 3, and 3; and times in system of 4, 5, and 4. Maximum occupancy is 3 and maximum waiting is 2. The nine-event trace completes at an event cap of nine; a cap of eight stops it without a summary. The time cap is exclusive: a cap of seven stops before the last departure, also without a summary. A fixture-only zero-time self-loop consumes the event cap at tick zero without a summary.

`deskReplicationPrecision` uses equal-weight per-run mean waits for customers arriving at or after warm-up. Use distinct seeds and the same units, warm-up threshold, and upper time cap in each run. A capped or empty measured run suppresses the aggregate rather than silently dropping that run. In the four-run example, the warm-up-filtered means are 0, 0.5, 1, and 1.5. The overall mean is 0.75 and dividing the sample variance of the four means by four gives squared standard error `5/48`. Treat the run, not the customer, as the replication unit. Each fixture seed identifies a fixed schedule; this arithmetic replay neither samples a real queue nor runs a native simulator.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results. The base schedule is exercised by `node --test test/research-experiment-execution/offline-experiment-receipts.test.mjs`.
