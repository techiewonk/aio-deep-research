# Qualitative analysis replays

From the checkout root with Node.js 22 or later, run the bundled fictional cases:

```sh
node skills/research-qualitative-analysis/scripts/check-corpus-lineage-sampling-and-card-sort.mjs
```

The JSON receipt includes the source text, exact row IDs and fixture revisions. The command does not accept other inputs or contact a provider.

## Corpus and sampling

- **Token lineage.** `A`–`E` retain Spanish, French and English text, repeated terms and negation. The pinned rule applies NFC and default lowercase, then takes maximal runs of Unicode letters and marks. It neither removes stop words nor stems. `café` and `jardín` each occur four times, `not` twice and `no` once. The alternate rule retains ASCII hyphens between token parts: only `E` changes, each base term falls to three and `café-jardín` goes from zero to one.
- **Seed sensitivity.** The two-feature toy k-means uses raw `café` and `jardín` counts and two clusters. Seed indices `0` and `2` pick adjacent initial documents `A/C` and `D/B`; a distance tie goes to the first centroid. After aligning the otherwise arbitrary labels, only `E` switches (`1/5` documents; `4/10` unordered pairs change co-membership). This measures instability on these five documents, not topic quality or expected instability in another corpus.
- **Reference error.** Independently of the clustering, the rule `not` or `no` predicts `concern`; other rows predict `okay`. Join the supplied fictional reference judgments by ID, not row order. With rows reference and columns predicted, both ordered `concern`, `okay`, the table is `[[2,1],[1,1]]`. `D` is a missed concern and `C` a false concern. This is a fixture tally, not a validated multilingual sentiment method.
- **Theoretical sampling.** `S2` contradicts the emergent first-visit rule: the visitor saw directions early and did not get a map. `B1` predicts map-getting only for first-time visitors with late directions; `B2` predicts it for any visitor with late directions. The next proposed case keeps late directions as in `S1` but uses a repeat visitor; the two boundaries predict different outcomes. The contrast was not observed. Saturation remains unestablished until that check is observed and any new contradiction is reviewed; even then the result calls for judgment, not automatic closure.

## Grouping, card sorts and journey

- **Grouping audit.** The supplied mock decisions retain `hours discoverability` from `R1/R2` and `room identification` from `R3`. `Staff hostility` remains in the rejected list with `R2` and the reason for rejection. The invented uptake metric is rejected for lack of outcome measurements, and its name and value do not enter the receipt. No model, real reviewer or campaign was run.
- **Card sorts.** Count a pair only when both cards appear in a sort. With `A` omitted in `T4`, the together/eligible counts are `AB=0/3`, `AC=2/3`, and `BC=2/4`. `AB` is an observed zero, not an unknown pair. `C` sorts with anchor `A` in `T1/T2` and `B` in `T3/T4`. A separate test must ask new participants to match cards to proposed labels without showing the original groups; that test is pending.
- **Journey.** `J1` anchors the booking task, `J2` the lost confirmation and notebook workaround, and `J3` the lack of lasting proof. None verifies whether the booking went through. Room pickup has no evidence; wanting to reassure partners is an unconfirmed motive, not a finding. A retrievable confirmation is a proposal grounded in `J2/J3`, not a tested remedy.

Only the local Node replay is covered. Live sampling, reviewer judgment, label validation, remedy outcomes and replication in other runtimes were not observed. External providers and deployment are out of scope.
