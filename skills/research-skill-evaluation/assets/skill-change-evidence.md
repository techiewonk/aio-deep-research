# Skill change evidence checks

Use this R44 revise route when an evaluation proposes a default change, a prompt revision, or a recurring-miss fix. Return to the owner of a failed check before considering release. The companion helper replay accepts only bounded local fictional records. From the checkout root, run:

```text
node --test test/research-skill-evaluation/scripts/check-skill-change-evidence.test.mjs
```

| Review | Required record and decision |
| --- | --- |
| Handoff recovery | Record the missed handoff, attempted intervention, returned artifact digest and same-revision required check separately. A missing return, skipped check, or stale check leaves recovery open. A written fix or static validation is not a host rerun. A real manual recovery needs an observed return and exact evidence; automated activation and improvement require separate rerun and comparison evidence. |
| Default change | Freeze a valid and deliberately broken control for the detector. Reject if it accepts both, even if matched trials favor the change. Compare the manual handoff count on the same bounded slice, but reject lost or changed mandatory provenance in this no-provenance-change slice. Passing these gates only makes a proposal reviewable; require independent detector evidence, a prespecified observation window, and the applicable release decision before changing a default. |
| Screening method | On the same frozen fictional card, compare a title-only rule with an evidence-first rule. The title matches but a required field is unknown: title-only includes; evidence-first holds. Use the hold as the negative fixture because it preserves the difference between absent and unknown evidence. |
| Prompt revision | A same-name change in bytes requires a new decision. Retain the exact last passing prompt bytes as the rollback input. Pin candidate, fixture and rubric digests to the required negative case. A missing or changed uncertainty value blocks promotion. A fixture pass is not release approval. |
| Cost ledger | Use one pinned local fictional rate card for every attempt, including retries. Count uncached input, cached input and output in disjoint categories. Sum integer toy credits and mark the first cumulative estimate strictly above the cap. Without billing evidence the actual charge is unknown. |
| Composition | Keep a disabled optional reviewer handoff blocked. A helper can return while its caller fails: a missing required ledger is not completion. A pinned ledger still needs review. |
| Recurrence | Count distinct case IDs per named rule, collapse repeats, and discard one-off proposals. Rank by distinct affected cases, then effort and rule ID. Link each proposal to a named check, frozen fixture and exact before/after revisions. An untested correction stays open; a modeled fail/pass pair is pending fixture review. Do not retain raw traces in the proposal. |

The existing evaluation owner handles matched trials and grader calibration. Recurrence uses the owner's existing improvement-queue ranking for effort and stable tie-breaking. The new checks are limited to decisions the fixture can exercise: no human recovery, host execution, live timing, billing, approval, or scientific support is established by replay.
