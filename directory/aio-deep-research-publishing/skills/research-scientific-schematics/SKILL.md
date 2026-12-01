---
name: research-scientific-schematics
description: Create an editable schematic from a reviewed methods or conceptual-model record with explicit components, relationships, and an exact source revision.
---

# Make a method schematic

List each component and directed relationship from the reviewed methods record. State the relationship in words; don't imply causation from visual proximity or add components that are not supported. Use a separate conceptual illustration for abstract messaging and a research flow for counts.

For a compact directed schematic, give `scripts/method-graph.mjs` a JSON file containing `schemaVersion: 1`, `sourceRevision`, `nodes` (`id`, `label`), and `edges` (`from`, `to`, `label`). Run `node scripts/method-graph.mjs METHOD > schematic.mmd`. Retain the editable Mermaid, exact input and checked export. The helper checks identifiers and relationships, not whether a scientific source supports them. Inspect the rendered labels and compare each edge with the reviewed method before accepting it.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
