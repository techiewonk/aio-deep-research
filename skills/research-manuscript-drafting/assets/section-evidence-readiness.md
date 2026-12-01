# Section evidence readiness

Use this check to review an evidence-linked section plan while sources, adjudication, or figures are still outstanding. It can accept a review record for planning without marking the draft ready. It does not draft, render, verify scientific support, or authorize publication.

```text
node scripts/check-section-evidence-readiness.mjs EVIDENCE_PLAN MANUSCRIPT_PLAN CLAIMS SOURCE [PLANNING_REVIEW]
```

Use regular files on trusted local storage. The checker reuses the manuscript plan checker for section allocations, claim and source file digests, UTF-8 byte spans, and display placement and ownership. The planning overlay and review each accept up to 64 KiB of UTF-8 JSON. Digests identify exact bytes, including whitespace and final newlines.

## Planning overlay

Set `kind` to `section-evidence-plan`, `schemaVersion` to `1`, and `manuscriptPlanSha256` to the SHA-256 of the exact manuscript plan file. Set the supplied integer `pageLimit`. In `allocations`, give each plan section exactly one `{id, quarterPages}` row. For an eight-page Introduction / Results / Discussion plan, `8 + 16 + 8` quarter-pages fit exactly. These are estimates; `renderedPages` remains `null`.

In `figures`, give each manuscript-plan display a row such as `{"id":"figure-2","render":null}`. Give Figure 2 its section and owner in the manuscript plan. A display can have a current source span and still have no render; a `null` source is a separate condition. This planning checker only accepts explicitly unrendered figures.

In `claims`, give each manuscript-plan claim one binding. For example:

```json
{
  "id": "C2",
  "words": 250,
  "outcomes": [{"id":"future-tray-count","evidenceIndex":null}],
  "figureIds": ["figure-2"],
  "review": {"id":"review-C2","stance":"disputed","adjudication":"pending"},
  "wording": null
}
```

`words` is a planned allocation, not a word count; the sum of claim allocations must fit the owning section. For a result with evidence, use its zero-based index in that claim's manuscript-plan `evidence` array. Each span must be assigned once. Use `null` for an unfilled result; the manuscript-plan claim must name an owner and reason in `open`. Each `figureIds` entry must match a known display. Use `supported` with `not-required`, or `pending` or `disputed` with `pending` and a named open item. The checker does not adjudicate disputes. If supplied, `wording` must exactly match the UTF-8 bytes of the pinned claim span.

## Review and handoff

Record a review in a separate JSON file with `kind: "section-evidence-plan-review"`, `schemaVersion: 1`, `evidencePlanSha256` (the exact overlay's digest), `reviewerId`, and `decision` (`accepted`, `pending`, or `declined`). The overlay pins the manuscript plan, which pins the claim and source files. A recorded acceptance applies only when the budgets fit, the provided locators are current, and unresolved claims and proposed figures are visible and assigned. `locatorsCurrent` describes provided locators; it does not mean that an explicitly missing result has evidence.

- Exit `0`: `recorded-review-accepted` for planning. `draftReady` is still `false`; consult `draftBlockers`.
- Exit `1`: `not-accepted`; consult `planningBlockers`.
- Exit `2`: invalid input or checker failure; no handoff emitted.

`reviewedWording` contains only explicitly supplied, supported wording with current locators and no open claim item or missing result, and only after planning acceptance. Pending and disputed claims retain their IDs, evidence slots, owning section, figures, and review dispositions, not their proposed wording. Keep bookkeeping fields such as section titles and open-item reasons free of candidate prose; this is a structured projection, not a general text redactor. A review record is a declaration, not authenticated approval or permission to use the wording as final manuscript text.

### Route coverage gaps before drafting

Seed bindings by subsection and evidence slot from the reviewed notes; count distinct sources whose locators match current notes, not repeated citations. On reseed preserve reviewed rows and recheck their locators. A single-source exception records subsection, slot, source, decision and reason. Route available unbound coverage to mapping and absent extracted coverage to extraction. For chapter-level review give each requirement a priority and owner and name the exact conclusion that depends on an essential requirement. Unverified central table evidence blocks its conclusion; a missing decorative illustration remains visible without blocking it. A display used as evidence is not optional. See the [subsection](editorial-and-results-readiness.md#subsection-evidence-readiness) and [chapter](manuscript-evidence-handoffs.md#venue-style-evidence-readiness-and-substantive-review) cases. Neither replaces the plan's claims and source-span checks.

## Chapter revision handoff

Against an agreed chapter roster, compare exact editable text, in-scope source availability and revisions, and agreed versus permitted figure inventory per chapter. Track duplicate edit claims separately from evidence and composition. Resolve edit conflicts first, then coverage gaps and stale bindings. In the [chapter handoff exercise](manuscript-revision-handoffs.md#manuscript-draft-and-handoff-checks), a changed source invalidates only the dependent bindings, not permissions for unrelated figures. A recorded claim grants no editing rights.
