# Local model-evaluation receipts

From the repository root, run the shared fixture with Node.js. It uses only fictional classroom, library, and administrative records.

```sh
node --test test/research-model-evaluation/scripts/check-benchmark-exposure-and-staged-validation-receipts.test.mjs
```

| Receipt | What the fixture checks |
| --- | --- |
| Benchmark exposure | Compare normalized exact matches and token Jaccard overlaps of at least `0.6` against toy training and release snapshots. Preserve candidate source, similarity, and review disposition. A confirmed match establishes fixture exposure; `clean` requires both snapshots checked and no unresolved candidate. Report exposed, clean, and unknown accuracy separately with their denominators. Here the three scores are `1`, `0.5`, and `0`. |
| Segmentation | Reuse the local geometry, hierarchy, split, and matching checks for each subject. Reject an axis transpose, unknown class key, nonbinary entry, child outside its parent, and development overlap. Dice omits jointly empty class masks and scores one-sided empty masks zero; average classes within each scored subject, then subjects equally. The pinned aggregate is `5/12`. The existing strict `IoU > 0.5` matching score is separate from Dice. |
| Spatial handoff | Keep display-slide region coordinates with both predicted counts and the independent count. Carry the toy model and license revisions in the manifest and on the predictions only. Keep the declared label for audit, but identify model-origin values as predicted and flag contradictory labels. |
| Staged validation | Record development and disjoint discrimination evidence for a fictional room queue. Identify external calibration as missing, specify the next evidence step, and withhold validated use. Cohort IDs detect explicit overlap; they do not establish independence outside the supplied ledger. |
| Tabular diagnostics | Reuse the local tree receipt for held-out classification accuracy, regression MAE, gain ranks, lineage checks, and minority OOB counts. The toy stumps use fixed splits with fitted leaves. Verify the supplied plotted-rank data against the same-fit table. Report minority and majority denominators at each frozen tree count; report `null` rather than zero when no errors can be estimated. Gain is not causal evidence, especially with correlated inputs. |
| Two-stage moderation | Score prompt and output labels separately on redacted placeholders. Report observed and eligible denominators, and retain `unavailable` for an absent screen instead of assigning `clear`. |

These receipts do not inspect real training data, run a spatial predictor, verify a license, validate a live model, render a chart, train a production forest, run a moderation service, or establish human review or operational approval.
