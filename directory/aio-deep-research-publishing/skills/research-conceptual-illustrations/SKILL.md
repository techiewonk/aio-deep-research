---
name: research-conceptual-illustrations
description: Build a labeled conceptual image or graphical abstract from an approved brief. Record generation provenance and never present conceptual artwork as empirical imagery.
---

# Illustrate a research concept

Identify the concept, intended audience, permitted source material, and which elements are conceptual. Keep empirical images tied to actual documented observations in a separate workflow. Do not substitute generated imagery for those observations.

The bundled renderer makes an editable three-panel SVG from an original brief. Required JSON fields are `schemaVersion: 1`, `kind: "conceptual"`, `title`, `briefRevision`, and exactly three `panels` with short `label` and `icon` fields. Icons can be `inputs`, `comparison`, or `record`. Run `node scripts/concept-panels.mjs BRIEF > illustration.svg`. The SVG declares that it is conceptual and embeds the brief and renderer digests. Check the meaning, order, labels and accessibility of the export before release and apply the venue's disclosure rules. This is a local template, not an open-ended image-generation service.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
