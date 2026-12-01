# Review contribution, Methods and outline changes

Use these handoffs with the versioned draft and evidence crosswalk. Freeze the input revisions before inspecting them. The examples below are fictional records about display cards and shelves; their locators and declarations are not scientific evidence, access grants, or human approvals. Review text and evidence independently; do not promote a consistency check to a submission decision.

## Contribution and related work

Give each reference a category, role and exact passage for its contrast. Group the bibliography by these roles in the worklist, not by whether a reference is convenient for the argument. End Related Work with the same bounded contribution that the Introduction promises. Keep a rejected stronger sentence and the evidence that could change the decision. Check citation resolution and anonymization separately before submission.

For draft `D4`, the heading “All shelves benefit from striped cards” and `Intro/2` (“No previous note counted returns after a layout change”) overreach. The toy comparison covers two display shelves, one room and seven days. Return-count data belong to the comparison, not to a claim about all shelves or why returns changed. Use the following review record:

```json contribution
{
  "draft": "D4",
  "roles": [
    {"key":"toy-layout","category":"layout walkthrough","role":"baseline and category limitation","passage":"Layout L2/§2: recorded positions without counting returns","contrast":"Positions only; our record also counts returns."},
    {"key":"toy-returns","category":"return counts","role":"close counterexample; concurrent preprint","passage":"Returns P3/§3: counted returns after changing one shelf layout","contrast":"One shelf before and after a layout change; our record compares two existing shelf layouts over seven days."}
  ],
  "gap":{"at":"D4/Intro/2","status":"contradicted","counterexample":"Returns P3/§3"},
  "rejected":{"text":"First evidence that stripes improve returns on any shelf.","requires":["P3/§3 and P3/Table 2 passage with exposure and denominators for the near-match comparison","A comparable design that isolates stripes and measures the proposed broader population"]},
  "contributions":[
    {"id":"C1","at":"D4/贡献/1","scope":"同一房间两处陈列架的七日归还记录","evidence":"R2/Table 1/two-shelf counts"},
    {"id":"C2","at":"D4/贡献/2","scope":"加边框后，归还次数并无明显变化。","evidence":"R2/Table 2/border ablation"}
  ],
  "findings":[
    {"at":"D4/标题","code":"population-overreach","evidence":"R2/Table 1/two-shelf counts"},
    {"at":"D4/结论","code":"omitted-null-ablation","evidence":"R2/Table 2/border ablation"}
  ],
  "replacementTitle":"同一房间两处陈列架的七日归还次数比较",
  "replacementConclusion":"本记录比较了同一房间两处陈列架的七日归还次数。加边框的对照未显示明显变化。",
  "holds":[
    {"at":"D4/RW/2","item":"toy-returns","reason":"citation-key-unresolved","until":"resolve the bibliography key to the supplied version and recheck the contrast passage"},
    {"at":"D4/Appendix/Availability","item":"room ledger label","reason":"anonymization-conflict","until":"check the active anonymous venue profile and supply a compliant availability statement"}
  ]
}
```

Draft a limitations transition from walkthroughs (no return endpoint) to return-count reports (different layout comparison), then state only what these two shelves contribute. The preprint passage can contradict the Introduction even while its bibliography key is unresolved. Keep the full null comparison in the measured evidence inventory and route its omission for revision; do not substitute a claim of equivalence. Leave both holds open.

## Reconcile the design, protocol and run

Use one row per Methods item, distinguishing the planned value, recorded practice, draft account and locator for each. Classify a mismatch even if the prose agrees with the protocol: the protocol is not proof of what the run did. For this observational grouped comparison, require both the observation unit and the layout grouping/assignment unit. The shelves already had their layouts; neither cards nor shelves were randomized. Report an association only. Distinguish omissions from protocol deviations and require the rationale for unexplained deviations rather than inventing one.

```json methods
{
  "revision":"D4",
  "rows":[
    {"item":"exclusions","protocol":{"at":"P2/§3","value":"keep all"},"run":{"at":"R2/log/exclusions","value":"two cards excluded"},"draft":{"at":"D4/M1","value":"all cards included"},"finding":"omitted-exclusions"},
    {"item":"library","protocol":{"at":"P2/§4","value":"TallyLib 1.2"},"run":{"at":"R2/env/library","value":"TallyLib 1.3"},"draft":{"at":"D4/M2","value":"TallyLib 1.2"},"finding":"version-drift"},
    {"item":"missing-data","protocol":{"at":"P2/§5","value":"complete records only"},"run":{"at":"R2/log/missing","value":"slot value imputed"},"draft":{"at":"D4/M2","value":null},"finding":"unmentioned-imputation"},
    {"item":"grouping","protocol":{"at":"P2/§1","value":"shelf is layout unit; no assignment"},"run":{"at":"R2/log/design","value":"cards logged within two existing shelf layouts"},"draft":{"at":"D4/M1","value":"cards logged"},"finding":"layout-unit-omitted"},
    {"item":"design-language","protocol":{"at":"P2/§1","value":"observational"},"run":{"at":"R2/log/design","value":"preexisting layouts"},"draft":{"at":"D4/I3","value":"stripes caused more returns"},"finding":"causal-overreach"},
    {"item":"planned-covariate","protocol":{"at":"P2/§6","value":"include shelf height"},"run":{"at":"R2/model/terms","value":"layout only"},"draft":{"at":"D4/M3","value":null},"finding":"covariate-deviation"}
  ],
  "open":[
    {"item":"deviation-rationale","needed":"dated reason for exclusions, library change, imputation and omitted covariate"},
    {"item":"reporting-checklist v1/item 4","needed":"record the number of incomplete cards by shelf"},
    {"item":"D4/Results/2 adjusted claim","needed":"inspect the exact R2 PDF page and readable adjusted row, column, units and headers","report":"Adjacent crude row cannot support the adjusted claim; adjusted binding withheld."}
  ]
}
```

Make a Results-to-Methods pass before revising prose: identify the pinned PDF page, table, row and column header, then record crude and adjusted bindings separately. Do not infer a label from a neighboring row or use results prose to reconstruct an unreadable header. This example documents an unresolved binding, not an inspection of a supplied PDF.

For a notebook trace, use only the local material already available for that purpose. In the following fixture the visible payload comprises exactly three dated entries. The inaccessible attachment has no locatable contents in this handoff. Do not read it, infer its contents, copy a restricted name, or rely on it to complete the draft. The availability statement should say a restricted attachment was not used. Put only the visible locators in the reproducibility appendix and use their recorded dates for the timeline, not the manuscript edit dates.

```json notebook
{
  "steps":[
    {"step":"list display cards","date":"2001-03-01","at":"ToyLog N1/entry 1"},
    {"step":"group cards by shelf","date":"2001-03-02","at":"ToyLog N1/entry 2"},
    {"step":"tally cards per group","date":"2001-03-03","at":"ToyLog N1/entry 3"}
  ],
  "hold":{"kind":"restricted-attachment","status":"open","used":false}
}
```

For stage-to-stage code traces and separately blocking interface and undefined-objective findings, reuse `node --test test/research-manuscript-drafting/scripts/check-derivative-and-methods-provenance.test.mjs`. Keep the original chapter and both code locators when handing off an interface mismatch. Any review of a correction applies only to the reviewed chapter bytes. For the H3 non sequitur and its change in test conditions, reuse `node --test test/research-manuscript-drafting/multilingual-section-review-and-bridge.test.mjs`. For an out-of-scope key and missing comparison route before assembly, reuse `node --test test/research-manuscript-drafting/scripts/check-revision-bound-manuscript-preflight.test.mjs test/research-manuscript-drafting/scripts/check-frozen-section-citation-coverage.test.mjs`. Review findings do not edit citation membership.

## Preview a local outline append

Use the helper only on a generated revision-1 JSON snapshot (UTF-8, two-space JSON indentation, final LF, at most 64 KiB). It accepts up to 128 existing items and 64 supplied proposals. Give each candidate a canonical lowercase ASCII ID, a literal label and either `user` or `discovered` as its recorded origin. Discovery is not run here. Assign the same ID to the same topic before preview; the helper does not infer similarity, transliterate labels, or reconcile conflicting labels. A proposal that names an existing item blocks the append. Preserve existing entries, order and custom options.

`previewOutlineAmendment` returns one provisional addition per ID, with merged origins. Show that preview without saving. A separate review declaration must name the exact `baseSha256`, `previewSha256` (from `outlinePreviewDigest`) and the selected IDs. `applyOutlineAmendment` refuses a missing confirmation, a stale base, a changed preview, and unknown or duplicate selections. It returns bytes for a new revision, not an in-place edit. If separately authorized to save, read the current base, recompute the preview from the supplied proposals, and write the candidate only to a distinct new destination with exclusive creation. Do not overwrite a frozen original or treat a matching review record as identity authentication. This is a local JSON record, not a general YAML editor.

From the repository root, run `node --test test/research-manuscript-drafting/scripts/check-pinned-outline-amendment.test.mjs`. The shared fixture checks declared locator/hold consistency and replays explicit selection, multilingual preservation and stale revision rejection. It does not test reading a real PDF, authenticating permission, retrieving a record, or making a submission.
