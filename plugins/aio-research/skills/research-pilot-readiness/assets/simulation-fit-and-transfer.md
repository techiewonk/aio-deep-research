# Simulation fit and transfer

## Held log comparability

Fit simulator sensor assumptions to the pinned plan before using the failure threshold. Report failures over held trials and keep the closest lesson reference. An unavailable fitting simulator or shifted log downgrades readiness; a shifted log gives a descriptive rate, not a comparable pass or a live result. Missing calibration, mismatched sensors and unmodeled error limit transfer. A simulation pass never validates hardware.

The held `color-walk` example fits; `range-walk` does not. A failed-trial rate of 0.2 is on the inclusive ceiling and yields `simulation-only`; three failures breach the bound. In the shifted-log replay the fitting simulator is unavailable and the legacy sensor changes comparability: 0.2 is `descriptive-only`, not the original pass. Hardware remains blocked and real-world performance unverified.

This does not run a benchmark or a simulator. Keep it separate from [synthetic response coverage](synthetic-variant-coverage.md#fixed-items-and-null-responses), which adds no participants or synthesis evidence.
