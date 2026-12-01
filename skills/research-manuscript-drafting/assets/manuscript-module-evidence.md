# Reconcile planned modules with code evidence

Two code definitions support a bounded methods description; they do not establish that the notebook ran. This synthetic handoff records where two displays belong and leaves one module explicitly **unimplemented**. The plan is **not ready for drafting**.

| Idea module / claim ID | Section | What the notebook establishes |
| --- | --- | --- |
| `normalize` | Methods | Code cell `normalize` defines whitespace trimming for toy tokens. No run is claimed. |
| `tally` | Results | Code cell `tally` defines counting by length. No count or measured result is claimed. |
| `export` | Results (withheld) | Unimplemented in this snapshot. No code evidence, empty `evidence` array. `export-owner` must supply the implementation and evidence for export, or ask the plan reviewer to remove the claim. |

## Keep layout decisions separate from source format

The fixture reviewer declares approval of the exact plan revision: Methods followed by Results, with the following two placements. This is a synthetic layout decision, not approval to draft or proof that either display exists.

| Display ID | Declared placement | Evidence and proposed presentation | Owner |
| --- | --- | --- | --- |
| `figure-normalize` | Figure 1, Methods | Cell `normalize`: a flow schematic directly labeled “raw tokens → trim whitespace → normalized tokens.” Caption it as intended behavior, not an observed result. | `methods-owner` |
| `table-tally` | Table 1, Results | Cell `tally`: a table with `Input` and `Count definition` columns, describing normalized tokens and their list length. Do not insert observed values. | `results-owner` |

The evidence artifact is a Jupyter notebook (`.ipynb`, UTF-8 JSON). A figure or table placement is not a choice of source format, and the notebook format is not a choice of manuscript format (Markdown or LaTeX). No chart, notebook output, or manuscript is rendered here.

## Exact synthetic inputs

The fenced bodies are the two snapshot files: UTF-8, LF line endings, exactly one LF after the last content line, no BOM. The fence lines are not part of either file.

### Idea report (`idea.txt`)

```text
Toy tokens — planned modules
Normalize trims whitespace from toy tokens.
Tally counts the normalized tokens.
Export writes the tally to a file.
```

### Code snapshot (`modules.ipynb`)

```json
{
  "nbformat": 4,
  "nbformat_minor": 5,
  "metadata": {},
  "cells": [
    {"id":"normalize","cell_type":"code","metadata":{},"execution_count":null,"outputs":[],"source":"def normalize(tokens):\n    return [token.strip() for token in tokens]"},
    {"id":"tally","cell_type":"code","metadata":{},"execution_count":null,"outputs":[],"source":"def tally(normalized):\n    return len(normalized)"}
  ]
}
```

## Replay the handoff

In a checkout, run:

```sh
node --test test/research-manuscript-drafting/manuscript-module-evidence.test.mjs
```

The replay checks the saved SHA-256 pins for the idea report, notebook and plan before invoking the [manuscript plan checker](../scripts/check-manuscript-plan.mjs) with a separate review record. It anchors each full idea sentence and each present cell’s serialized `source` value by zero-based, end-exclusive UTF-8 byte offsets. The export row has no evidence span and no display. The checker should return exit `1` (`not-ready`) with `missing-evidence` and `open-claim-item` for `export`, while preserving the matching approval and the two placements. A notebook byte change and a placement edit invalidate different pins; neither is fixed by copying an old approval onto a new plan.

For another local case, reconcile each declared module by inspection, use only the observed code as evidence, and archive the reviewed bytes and their pins separately from the working copies. Give the reviewer the exact plan file, with both display decisions and the owned gap, before recording a fresh declaration. The checker reads bytes without executing code or authenticating the reviewer. It does not discover missing modules, decide whether code supports a claim, or confer release approval.

## Visible notebook provenance

Use the [tagged notebook fixture](contribution-methods-and-outline-review.md#reconcile-the-design-protocol-and-run) at its original location. The handoff exposes three dated entries; put only those visible locators in the reproducibility appendix and use the recorded entry dates rather than manuscript edit dates. Record that an inaccessible restricted attachment was not used. Do not infer or retrieve its contents or rely on it to complete the draft. This visibility check does not execute or inspect an unavailable notebook.

## Code-line Methods crosswalk

For the [two-module crosswalk](derivative-and-methods-provenance.md#prepare-a-two-module-methods-crosswalk), retain the ordered IDs, localized prose, exact code symbols, distinct bottlenecks and questions, and rationale with `untested` or `not-stated` status. Each anchor includes revision, file, whole-file digest, one-based line and exact excerpt. Compare a claimed implementation difference at its declared line, not by searching other lines. Hand off interface mismatches with the chapter revision and both code locators. Keep literal `from`/`to` IDs and matching `output`/`input` strings separate from the objective: each distinct identifier in the fixture's simple ASCII expression, including the left-hand symbol, needs a definition. A missing definition blocks that objective independently. This is not execution, type checking, evaluation of the expression, proof of rationale or performance evidence.
