# Section merge and frozen approval

Use this optional pre-draft check to compare a frozen section plan with a proposal. It verifies an explicitly named two-subsection merge, reports evidence gaps, and tells you when the existing review no longer applies. It never rewrites a plan, retrieves a source, or grants draft clearance.

## Run the check

```text
node skills/research-manuscript-drafting/scripts/check-section-merge-and-frozen-approval.mjs BASE BASE_SHA256 PROPOSAL PROPOSAL_SHA256 REVIEW REVIEW_SHA256 [LEFT RIGHT NEW_ID]
```

Use regular files on trusted local storage. Supply independently recorded SHA-256 pins for the exact bytes of all three files; whitespace and line endings count. Each record is UTF-8 JSON (no BOM, duplicate keys, or extra fields), at most 64 KiB and 12 levels deep.

- For a current-plan check, provide the same file and pin as both `BASE` and `PROPOSAL`.
- For a general comparison, give two revisions and omit the last three arguments. This diagnoses the proposal without claiming it is a valid bounded merge.
- For a merge check, name the two adjacent H3 IDs in order and a new H3 ID. The proposal must replace the pair in place. Concatenate the old evidence needs and claims in order, retaining their exact IDs, request text, and bindings. Supply the merged focus and update the parent lead's H3 list if a lead is present. No other field may change in this check. The report lists every old subsection and need, including identity mappings for unchanged subsections. The old ID map and review do not apply to the proposal.

## Record the inputs

Both plan files have `kind: "section-merge-plan"`, `schemaVersion: 1`, and:

- `sourceIds`: zero to 64 distinct local source IDs.
- `taxonomy`: one to eight `{chapterId, label}` entries. The chapter IDs must match the skeleton in order.
- `chapters`: one to eight `{id, synthesis, lead, subsections}` entries. `synthesis` is declared text or `null`; `lead` is `{obligation, subsectionIds}` or `null`. The lead's IDs must cover the full H3 order. Use `null` to record a missing synthesis or obligation explicitly.
- Each `subsections` list has one to twelve `{id, focus, needs, claims}` entries. `needs` holds one to twelve `{id, request}` entries. `claims` holds zero to 24 `{id, kind, needIds, bindings}` entries. `kind` is `single` or `comparison`; name at least one local need (at least two for a comparison), up to twelve. A claim has up to 24 `{needId, sourceId, tier}` bindings, with no duplicate need/source pair. `tier` is `title` for metadata only or `full` for a full evidence binding as declared by the reviewer. Chapter, subsection, need, and claim IDs are unique within their own types across the plan. IDs use up to 64 ASCII letters, digits, dots, underscores, or hyphens and start alphanumeric; prose fields are nonblank single lines of up to 240 characters.

For example, one H3 declaration could be:

```json
{
  "id": "H3-2",
  "focus": "Check the count record",
  "needs": [{"id": "N2", "request": "Locate a dated count with its unit."}],
  "claims": [{
    "id": "C2", "kind": "single", "needIds": ["N2"],
    "bindings": [{"needId": "N2", "sourceId": "Count", "tier": "title"}]
  }]
}
```

The separate review has `kind: "section-merge-review"`, `schemaVersion: 1`, `planSha256` equal to `BASE_SHA256`, `reviewerId`, and `decision` (`accepted`, `pending`, or `declined`). An accepted declaration covers only the exact base bytes; it is not a signature or evidence of reviewer authority. If taxonomy, skeleton, source assignments, or any plan bytes change, keep the reviewed files and request a separate review. After that review, use the new plan and review for a current-plan check; do not replace the old review in place.

## Read the report

- **H2 card:** The report restates the declared synthesis and ordered lead obligation. It can flag an incomplete card, but does not write or judge a synthesis.
- **Title-only evidence and comparisons:** A claim is `limited` when it has bindings but at least one need lacks a full binding; it is `blocked` when it has no bindings. Keep the original H3 and claim IDs until a merge is explicitly declared. `missingEvidence` lists the exact requests needed for reconsideration. A comparison is reported as unsupported if any of its required needs lacks a full binding.
- **Chapter retrieval:** Any H3 need without a full declaration anywhere in that H3 produces `hold-for-retrieval` on its chapter. `no-declared-retrieval-gap` means only that this check found no such gap; it does not authorize decomposition.
- **Source reuse and overlap:** Reuse counts distinct claim IDs per source, including title bindings; multiple bindings of the same source in one claim count once. Equal, nonempty declared source sets within one chapter trigger an overlap warning. The suggested distinction confines each H3 to its own nonshared, exact request text. If either side has no such request the distinction is `null`. This does not measure partial similarity or establish substantive differences.

Exit `0` means current declared review with no reported card, claim, retrieval, comparison, or overlap blockers. Reuse is informational. Exit `1` emits the report with at least one blocker or no current accepted review; exit `2` rejects the input without a report. All successful reports set `draftReady: false`. Check source holdings, evidence quality, whether the lead actually synthesizes the briefs, and reviewer authority separately.

## Assemble reviewed H3s

Use this [separate downstream check](revision-bound-manuscript-preflight.md#assemble-pinned-h3-sections-in-outline-order) after frozen-merge review, not as another operation of the merge checker. Start with a separately reviewed ordered manifest of section IDs, exact UTF-8 section pins and scoped allowed keys, plus any opt-in `includeTransition`. Supply separate `{id, text}` sections, with H3 first and exact comparison and limitation lines in the fixture. Its comparison requires two distinct allowed keys and its limitation at least one; cite supporting passages, not just a key quota. Use the [frozen citation coverage check](frozen-section-citation-coverage.md) to review citation scope separately.

Resolve missing, excess, duplicate and stale sections, evidence gaps, and template markers separately. A `reviewed` label clears none of them; changed bytes require a new independent review. Withhold all assembled text on any finding. Otherwise join sections in approved outline order, remove role markers, exclude the internal table and include a transition only when opted in. This works on declared fixture lines, not general Markdown, and does not validate entailment or grant authority to submit.
