# Frozen evaluation checks

Use these checks after the model-evaluation skill's split and leakage checks. The examples use invented tile records and a one-step teaching grid. They do not evaluate a real model, run an external simulator or provider, inspect any checkpoint bytes, or authorize release. From the checkout root:

```sh
node --test test/research-model-evaluation/scripts/check-holdout-consumption-and-seeded-policy-replay.test.mjs
```

## Holdout consumption

Keep a chronological log of **every attempted variant** and each frozen-holdout consultation. Record immutable split membership using stable item IDs so a new split name cannot hide overlap. In the fixture, an initial attempt is followed by one consultation and then a second, retuned attempt on a renamed split that shares an item. The retuned result is exploratory. Require a fresh split before considering a new confirmatory claim. The checker only tests disjointness from previously consulted items: verify independent split provenance, freeze the retuned variant and analysis plan, and conduct a new review before issuing a verdict. A disjoint ID list by itself is not confirmation.

## Text coding and revision reviews

- Pin the code vocabulary and per-code recall floor before scoring. Join predictions and independent reference labels by item ID, reject missing pairs, and compare assigned codes after reversing the input order. Preserve class support, correct counts, precision, recall, and the unstable item IDs. In the tile fixture, 19 of 20 first-pass codes match the fictional reference, but the one striped tile is missed and its prediction changes across orders. The fixture gate blocks release. The reference labels are **not** observations from human coders; paired human labels, agreement, and any adjudication remain open.
- Pin the principle set version and retain the principle ID on each response–critique–revision record. Compare preferences for the same pair regardless of display order. Opposite winners for the same two revisions go to unresolved human adjudication. The two fixture critiques and both preferences are prescribed toy inputs, not human judgments.

## Seeded episode and policy checks

- Pin a reset-state and episode-end oracle before replay. Key every event by evaluation seed, vector slot, and episode. Charge rewards (including the last reward) to the active episode; a following auto-reset starts a different episode and is not a transition. Keep success, failure, time-limit truncation, running, and never-started outcomes distinct. A zero return from a started episode differs from a missing return. The fixture has two reward channels, four slots per seed, seven transitions per seed, and a success denominator of ten started episodes (including the two timeouts, excluding the two never started). It compares an interleaved replay with a slot-by-slot replay, and rejects a cross-slot reset and a termination/truncation swap.
- Check evaluation seeds against training seeds and match the evaluation normalization ID to the declared checkpoint metadata. An unknown tag is unresolved; do not load or guess. A seeded replay with an overlap or mismatch may retain recorded returns for debugging but cannot be used for a comparison.
- Compare per-seed returns at equal transition counts, separately for training and held-out evaluation. On the three-cell teaching grid, run a seeded random policy, a two-value incremental estimate, and a Bernoulli policy-gradient update over five disjoint train/evaluation seed pairs. A zero-reward control shows why reaching the step budget does not demonstrate learning: both update rules leave their parameters unchanged. None of these outcomes supports a claim about real-world performance.
- Snapshotting an in-flight replay tests return and step-counter preservation across serialization. It does not establish parity between independently executed vector backends. No elapsed time or transitions per second is recorded. Keep real backend resume parity and timing-dependent acceptance open.
