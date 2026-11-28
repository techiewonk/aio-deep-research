---
name: research-figure-audit
description: Check exact figure exports, source outputs and captions against an audit worklist before submission; report any accessibility or semantic checks not performed.
---

# Audit research figures

Use the declared export, underlying source output and caption, each pinned to a digest. Compare numbers, units, uncertainty, figure identity, labels and accessibility separately. Do not approve a new export using findings from an older one. For conceptual illustrations, check the provenance and disclosure; for empirical imagery, check the observation record.

For byte-level checks, run `node scripts/audit-figures.mjs WORKSPACE WORKLIST`. The JSON worklist contains `schemaVersion: 1` and `figures`; each entry has `id` and `export`, `source`, and `caption` objects containing `name` and `sha256`. Use only regular top-level workspace files. The result confirms file identity or reports mismatches. It explicitly leaves scientific interpretation, rendering and accessibility for review. Do not mistake `files-match` for approval to publish.
