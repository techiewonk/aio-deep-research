# research-thesis-assembly references

Worked examples and method guides for the research-thesis-assembly skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="synthetic-inventory-chapter"></a>

## Chapter 1: Fixture inventory

This chapter describes the specimens in a synthetic inventory.

The inventory contains 12 specimens.

<a id="synthetic-synthesis-chapter"></a>

## Chapter 2: Cross-chapter synthesis

This chapter uses the same synthetic inventory as Chapter 1.

The inventory contains 14 specimens.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Thesis assembly review packet](#versioned-thesis-assembly-review-packet)

<a id="versioned-thesis-assembly-review-packet"></a>

## Thesis assembly review packet

Use this supplement to the [thesis assembly method](SKILL.md) before passing on a versioned draft. Keep the existing thesis map, source revisions, reuse labels, claim-audit findings and committee record. Attach these additional review records without replacing the source artifacts or closing prior findings. The packet works on explicitly inventoried content, not whole-document inference.

### Placement and language

- **Visual sequence (`reviewVisualSequence`).** List the ordered placements with their chapter, exact passage locator, explanatory role and SHA-256 of the passage text. Supply the current passage snapshots separately. Review repeated explanatory roles across chapters and keep both the old and current revision when a placement reopens. Use the resulting sequence as a handoff to figure review; page pacing, sketch-to-composition fit and rendering at intended size still need observation.
- **Terminology (`reviewTerminology`).** Pin a glossary revision and give each construct one canonical term, current aliases and obsolete spellings. Inventory linked table cells with artifact revisions. Keep named-entity exceptions exact to the artifact, cell, revision and spelling, with a reason. Compare before/after text in ordered, exact sentence records. Movement of a recognized `@key` or `\cite{key}` between sentences blocks the terminology proposal; a matching inventory only establishes the reported placement of those tokens. No global search-and-replace or citation verification.
- **Language edit (`planLanguageEdit`).** Inventory nonoverlapping proposed edits using UTF-8 source byte offsets and literal before/after text. Record wording-only versus substantive scope separately. Retain the original wording of substantive or unclassified edits in the preview and send those proposals back for meaning/evidence review. Check the generated worklist against the existing literal copyedit verifier before treating the preview as a valid mechanical handoff. The fixture covers a Chinese transition, an explicitly identified stronger claim, inline math and a citation. Similarity, rhetorical quality and meaning preservation are not inferred.

### Format and source alignment

- **Format (`reviewFormat`).** Compare the frozen structural inventory to the selected, versioned rule records. For each rule retain its ID, revision, exact expected location and state. Keep unselected rules open, and mark a selected rule for the other thesis format not applicable. `present-in-inventory` does not establish institutional compliance or that any section is adequate.
- **Front matter (`reviewFrontMatter`).** Use the body count as the reference only after choosing the frozen body record. Compare the declared Chinese (`zh`) and English (`en`) counts independently and report the exact location of each missing ancillary field under the supplied rule revision. Missing abstract records remain open. Return discrepancies for author review; do not update either abstract or any TeX file automatically.
- **Markdown/TeX (`previewSourceAlignment`).** Treat Markdown as the source of the mechanical edit and pin both passages by artifact, locator and text SHA-256. Preview only one ordinary `\cite{key}` substitution with a matching scoped decision record. This path is for literal, non-comment text with simple inline `$…$` math; it is not a TeX parser. Keep conceptual TeX-only edits in a return-to-Markdown queue. Retain each chapter's occurrence and meaning for a symbol collision. Hold writeback pending resolution of those meanings and locators at the relevant revisions. The scoped decision record does not authenticate permission, and the helper never writes to either source.

### Chapter reconstruction

- **`planReconstruction`.** Assign each source occurrence a stable content ID, chapter question, role, exact source locator and revision, and an explicit reuse or rewrite label. Give shared background one destination and keep every source location and the consolidation rationale. Preserve old figures and conflicting paper versions, holding them for rewrite/review rather than auto-selecting a winner. Record the intended bridge by neighboring chapter pair, question and draft locator. In methods, propose an omitted literal detail from a pinned source with its reuse label, and check the declared reference keys against the named notation revision. Keep unlisted keys open. The proposal is not a completed chapter rewrite or source-support judgment.

### Local checks

The [record helpers](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-thesis-assembly/scripts/check-versioned-thesis-assembly-review-packet.mjs) are read-only ES module functions. It is safe to inspect proposed records without building, publishing, or submitting anything. Run the shared fixture from a checkout root with Node 22 or later:

```sh
node --test test/research-thesis-assembly/scripts/check-versioned-thesis-assembly-review-packet.test.mjs
```

For a locally exported language preview and its scoped worklist, the same checkout verifier is:

```sh
node skills/research-manuscript-drafting/scripts/verify-copyedit.mjs SOURCE PREVIEW WORKLIST
```

The fixture uses fictional inputs only. Physical placement, accessibility, human sign-off, authorization, institution-specific conformance, and scientific support remain open unless observed separately. No render, build, writeback, or delivery is part of the check.
