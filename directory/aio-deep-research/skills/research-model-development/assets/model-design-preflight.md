# Model design preflight

See [Model-design checks before comparison](cohort-timing-and-architecture-conformance.md) for the pinned fixture, its assumptions, and the checkout test command. The [model design preflight module](../scripts/model-design-preflight.mjs) re-exports the pinned checker, which imports the cohort ledger and fixed-horizon ROC implementations from this same skill.
