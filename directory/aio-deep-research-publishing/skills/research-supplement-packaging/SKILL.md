---
name: research-supplement-packaging
description: Assemble exact reviewed research files into a new local supplement directory and record the manifest without publishing or submitting anything.
---

# Prepare a research supplement

Pin the accepted manuscript and venue requirements. Resolve figure/table references and check accessibility, formats, attribution, and release permission for each file before approval. Do not include raw or restricted data just because a result cites it.

The local staging helper accepts a JSON manifest with `schemaVersion: 1`, `requirementsRevision`, and `files` (`name`, `sha256`). Select reviewed, regular top-level files only. Run `node scripts/stage-supplement.mjs WORKSPACE MANIFEST NEW-DIRECTORY`. Inputs must match their expected bytes before the new directory is created. The receipt records the copied files and requirements revision. A failed write can leave partial files without a receipt; do not use such a directory. The tool does not inspect policies or confer publication approval.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
