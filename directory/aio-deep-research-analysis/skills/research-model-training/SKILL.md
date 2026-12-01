---
name: research-model-training
description: Train a versioned research model or baseline with explicit split lineage, evaluation rules, and a reproducible artifact. Use for model training and fine-tuning plans.
---

# Train a research baseline

Before training, freeze the design, unit, comparison baseline, train/evaluation split and metric. Confirm access and usage terms. Make hyperparameter choices on training or validation data, not on the held-out evaluation set. For fine-tuning, also record the base model revision, training configuration, checkpoints and evaluation policy; no fine-tuning provider is bundled.

The local example trains one nearest-centroid classifier. Run `node scripts/train-centroids.mjs SPLIT-DATA > model-receipt.json`. The version 1 input contains `training` and `evaluation` arrays; each row has a unique `id`, a `group`, a class `label`, and a fixed-length numeric `features` vector. Group and row IDs may not cross split boundaries. This checks the recorded split labels, not latent duplicates or leakage outside the fixture. The receipt includes fitted centroids, predictions, held-out accuracy, and input and trainer digests. It is neither a general training engine nor proof of deployment readiness.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
