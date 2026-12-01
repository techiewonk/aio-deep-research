# Synthetic theory-mapping handoffs

From the repository root, run `node --test test/research-theory-mapping/scripts/check-argument-rival-and-causal-handoffs.test.mjs`. The fixture contains no real studies or approvals. The checker structures reviewed annotations and evaluates explicitly seeded toy comparisons; it does not extract semantics from prose, discover mechanisms from wording, establish causality, or execute proposed checks.

- **Argument:** Annotate the input with stable node IDs and exact, unique quotes. Output is editable JSON; source spans are half-open JavaScript UTF-16 offsets into the named source revision. Strength rationales concern the supplied record, not truth. Keep missing reasoning and conflicting explanations in separate open issues.
- **Trade-off:** With positive predictions at `score >= threshold`, compare supplied settings on the same labeled rows. Increasing missed positives is a coupled harm when false alerts fall. An empty interval of requirements on the *same* threshold is distinct from settings with competing metrics. The holdout check is proposed, not observed.
- **Rivals:** Assign mechanism IDs during review, preserve the original wording as variants, and list the declared explanation space. The checker adds an untested null placeholder when none is supplied. Compare coded predictions only for the same observation and conditions within a brief. Equal predictions do not select a winner. Missing access does not eliminate a mechanism.

```json
{
  "argument": {
    "source": {"id":"sorting-notes","revision":"synthetic-v1","text":"In batch X, 7 of 10 cards were placed correctly with labels. The reference chart was held fixed. Keep the labels for the next batch. The batches may differ in difficulty. Review A says scorer leniency inflated the count. Review B says scorer strictness depressed the count."},
    "nodes": [
      {"id":"p1","role":"premise","quote":"In batch X, 7 of 10 cards were placed correctly with labels.","strength":"bounded","rationale":"Exact count for one labeled batch only."},
      {"id":"p2","role":"premise","quote":"The reference chart was held fixed.","strength":"bounded","rationale":"One controlled detail, not evidence of batch comparability."},
      {"id":"c","role":"conclusion","quote":"Keep the labels for the next batch.","strength":"provisional","rationale":"No matched unlabeled comparison."},
      {"id":"r","role":"rebuttal","quote":"The batches may differ in difficulty.","strength":"provisional","rationale":"Plausible, but difficulty was not measured."},
      {"id":"o1","role":"objection","quote":"Review A says scorer leniency inflated the count.","strength":"provisional","rationale":"A review assertion without a scoring audit."},
      {"id":"o2","role":"objection","quote":"Review B says scorer strictness depressed the count.","strength":"provisional","rationale":"An incompatible direction asserted for the same scoring pass, without an audit."}
    ],
    "links": [
      {"from":"p1","to":"c","type":"supports"}, {"from":"p2","to":"c","type":"supports"},
      {"from":"r","to":"c","type":"rebuts"}, {"from":"o1","to":"p1","type":"objects"},
      {"from":"o2","to":"p1","type":"objects"}, {"from":"o1","to":"o2","type":"contradicts"}
    ],
    "issues": [
      {"type":"inference","nodes":["p1","p2","c"],"missing":"No matched unlabeled batch; the count does not isolate the labels' contribution."},
      {"type":"contradiction","nodes":["o1","o2"],"missing":"No reference rescoring to distinguish upward from downward scoring bias."}
    ]
  },
  "threshold": {
    "rows": [{"score":0.9,"positive":true},{"score":0.6,"positive":true},{"score":0.65,"positive":false},{"score":0.2,"positive":false}],
    "settings": [0.5,0.8], "requirements":{"min":0.8,"max":0.5},
    "check":"On held-out labeled rows, repeat both settings on the same rows; if false alerts do not fall or misses do not rise, the coupled pattern fails to repeat."
  },
  "firstRivals": {
    "scope":"Card-sort error category on the same batch and scoring window",
    "space":["guide","practice","archive"],
    "variants":[
      {"id":"g1","mechanism":"guide","wording":"Labels act as a guide.","access":"available","prediction":"fewer-errors"},
      {"id":"g2","mechanism":"guide","wording":"Printed prompts steer the sort.","access":"available","prediction":"fewer-errors"},
      {"id":"g3","mechanism":"guide","wording":"Category cues direct placement.","access":"available","prediction":"fewer-errors"},
      {"id":"p","mechanism":"practice","wording":"Prior rehearsal helps.","access":"available","prediction":"fewer-errors"},
      {"id":"a","mechanism":"archive","wording":"Archived instructions differed.","access":"inaccessible","prediction":null}
    ]
  }
}
```

## Effect-centered handoff

Start at the recorded symptom. Register each candidate family with a check and its provenance; keep a proposed check separate from an anchored synthetic observation. Independent candidates are modeled as separate alternatives, not as statistically independent variables or validated roots. The AND row describes only the four seeded toy cases; it does not establish that the pair causes the observed symptom. An unresolved path may have a named family without a source or intermediate node.

```json
{
  "benchRivals": {
    "scope":"Reading bin at the end of the same instrument-bench demo",
    "observed":{"predictionCode":"higher-bin","source":{"id":"bench-demo","revision":"synthetic-v1","text":"The end-of-demo reading was in a higher bin than the reference reading."},"quote":"The end-of-demo reading was in a higher bin than the reference reading."},
    "space":["measurement","selection","treatment","controller-history","null"],
    "variants":[
      {"id":"m1","mechanism":"measurement","wording":"The display offset moved readings up.","access":"available","prediction":"higher-bin"},
      {"id":"m2","mechanism":"measurement","wording":"A shifted gauge zero lifted indicated values.","access":"available","prediction":"higher-bin"},
      {"id":"s","mechanism":"selection","wording":"The intake rule selects lower-output units.","access":"available","prediction":"lower-bin"},
      {"id":"t","mechanism":"treatment","wording":"The new setting increases the instrument output.","access":"available","prediction":"higher-bin"},
      {"id":"h","mechanism":"controller-history","wording":"A stored setting carried over from a previous run.","access":"inaccessible","prediction":null},
      {"id":"n","mechanism":"null","wording":"No systematic change from baseline.","access":"available","prediction":"unchanged-from-baseline"}
    ]
  },
  "delay": {
    "source":{"id":"bench-log","revision":"synthetic-v1","text":"The timestamped bench record shows a sample logged five minutes late. The queue log shows one waiting job. The roster shows no assigned operator in that slot."},
    "effect":{"id":"delay","quote":"The timestamped bench record shows a sample logged five minutes late."},
    "space":["infrastructure","measurement","staffing","paired-failure","environment"],
    "routes":[
      {"id":"queue","family":"infrastructure","kind":"independent-candidate","check":{"description":"Check whether the queue log records a waiting job in the delayed slot.","quote":"The queue log shows one waiting job."}},
      {"id":"clock","family":"measurement","kind":"independent-candidate","check":{"description":"Compare display and reference timestamps for the same slot.","quote":null}},
      {"id":"staff","family":"staffing","kind":"independent-candidate","check":{"description":"Check the roster for an operator assigned to the delayed slot.","quote":"The roster shows no assigned operator in that slot."}},
      {"id":"pair","family":"paired-failure","kind":"joint-and","inputs":["A","B"],"toyCases":{"00":false,"10":false,"01":false,"11":true},"check":{"description":"Check whether the seeded toy failure disappears when either input is off.","quote":null}},
      {"id":"unknown","family":"environment","kind":"unresolved-path","check":{"description":"Check whether an environment record exists for that slot. The origin and intermediate are not recorded.","quote":null}}
    ]
  }
}
```
