---
name: research-flow-diagrams
description: Turn screening or participant movement records into an editable flow and reconcile incoming, removed and continuing counts at each stage.
---

# Reconcile and render a research flow

Use a versioned screening or participant ledger. Map stages in documented order. Keep the count unit consistent; for example, reports and studies are not interchangeable. Verify stage totals before drawing. For procedural diagrams without counts, instead compare each step and decision to the reviewed procedure. Do not infer missing counts or fold distinct study arms into a serial flow.

The bundled helper supports a serial flow. Pass a JSON object with `schemaVersion: 1` and `stages`; each stage has `label`, `received`, `removed`, and `continued`. It emits editable Mermaid source only when the counts reconcile:

```sh
node scripts/serial-flow.mjs screening-ledger.json > study-flow.mmd
```

Keep the exact ledger and source diagram, inspect the rendered output, and return mismatches to the ledger owner. Multi-arm flows, process-only diagrams and format conversion are not implemented by this helper.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
