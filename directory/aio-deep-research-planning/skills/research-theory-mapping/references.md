# research-theory-mapping references

Worked examples and method guides for the research-theory-mapping skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="argument-rival-and-causal-handoffs"></a>

## Synthetic theory-mapping handoffs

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

### Effect-centered handoff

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

<a id="model-blend-taxonomy-and-ontology-fixtures"></a>

## Theory mapping: synthetic comparison fixtures

R12 worked records for packet `B-014f05d5e716e536`. All source IDs, spans,
review states and revisions below are fictional and local to this example.
From the repository root, run `node --test test/research-theory-mapping/scripts/check-model-blend-taxonomy-and-ontology.test.mjs`.
The tests read the JSON below and call the companion checker directly. This
is not evidence of external tool use, causality, or study authorization.

### F-07367246b12e154f: models and taxonomy

Align directed roles and predicates before comparing labels. Keep both
spans for a shared relation; a matching word with different roles does not
count. Compare blend and source-alone outcomes using the same measure. A
computed interaction pertains only to the declared Boolean model.

Use reviewed records with a single supported candidate to populate the
proposed branch/leaf map. A record with multiple candidates stays unplaced;
a leaf without placed evidence stays unsupported. The proposed map does not
replace the prior approved fixture revision. The checker does not approve
revisions or authenticate an approval.

```json
{
  "models": [
    {"source":"tray-model","revision":"r1","relations":[
      {"locator":"L1","excerpt":"A guide reduces misplaced tiles.","from":"cue","predicate":"reduces","to":"routing-errors","term":"guide"},
      {"locator":"L2","excerpt":"A buffer holds spare tiles.","from":"storage","predicate":"holds","to":"spares","term":"buffer"}
    ]},
    {"source":"card-model","revision":"r3","relations":[
      {"locator":"L4","excerpt":"A marker reduces cards filed in the wrong slot.","from":"cue","predicate":"reduces","to":"routing-errors","term":"marker"},
      {"locator":"L5","excerpt":"A buffer delays card release.","from":"delay","predicate":"postpones","to":"release","term":"buffer"}
    ]}
  ],
  "blend": {"factors":["guide","latch"],"outcomes":[
    {"id":"guided-lock","measure":"guided-lock-flag","sourceMeasures":["guided-lock-flag","guided-lock-flag"],"blendMeasure":"guided-lock-flag","rule":"all","requires":["guide","latch"]},
    {"id":"guide-visible","measure":"visibility-flag","sourceMeasures":["visibility-flag","visibility-flag"],"blendMeasure":"visibility-flag","rule":"all","requires":["guide"]}
  ]},
  "taxonomy": {
    "draftRevision":"r5",
    "approvedPrior":{"revision":"r4","label":"Card and tray practices"},
    "branches":[{"id":"organizing","leaves":["routing","batching","stacking"]}],
    "records":[
      {"id":"P1","reviewed":true,"term":"marker","candidates":["routing"],"span":{"source":"P1","revision":"r1","locator":"p2","excerpt":"Markers indicate destinations."}},
      {"id":"P2","reviewed":true,"term":"packet","candidates":["batching"],"span":{"source":"P2","revision":"r2","locator":"p4","excerpt":"Packets group outgoing cards."}},
      {"id":"P3","reviewed":true,"term":"buffer","candidates":["routing","batching"],"span":{"source":"P3","revision":"r1","locator":"p3","excerpt":"Buffer could refer to a staging area or a group."}},
      {"id":"P4","reviewed":true,"term":"bin code","candidates":["routing"],"span":{"source":"P4","revision":"r1","locator":"p5","excerpt":"Bin codes mark destinations."}},
      {"id":"P5","reviewed":true,"term":"bundle","candidates":["batching"],"span":{"source":"P5","revision":"r1","locator":"p6","excerpt":"Bundles group dispatches."}},
      {"id":"P6","reviewed":true,"term":"slot","candidates":["routing"],"span":{"source":"P6","revision":"r1","locator":"p7","excerpt":"Slot numbers guide placement."}}
    ]
  }
}
```

The six-paper case uses the complete corpus and all proposed leaves. The
four-paper case uses P1–P4 with the routing and batching leaves, including
one exact duplicate of P1 to exercise deduplication.

### F-0a701a0566f46319: ontology and transfer

The competency audit checks directed class signatures, explicit evidence
spans and any hierarchy dependencies named by each query. It does not prove
semantic completeness or infer edges, class identity or alias resolution.
In the frozen defective revision `r2`, the `route-placement` query depends
on the cyclic hierarchy and on a relation with no range. The directed reuse
case applies the `r3` replacement below to that relation and its edge and
clears the hierarchy cycle, so the reversed signature is tested separately.

Look up patterns by exact source, revision and locator, not label similarity.
Record conditions unconfirmed by the proposed context without dropping either
entry. A match on declared conditions would not establish transfer validity.

```json
{
  "ontology": {
    "revision":"r2",
    "prior":{"revision":"r1","relations":[{"term":"routes","domain":"card","range":"tray"}]},
    "classes":[
      {"id":"card","aliases":["holder"],"span":{"source":"toy-glossary","revision":"r1","locator":"L1","excerpt":"Card: item to file."}},
      {"id":"tray","aliases":["holder"],"span":{"source":"toy-glossary","revision":"r1","locator":"L2","excerpt":"Tray: destination."}},
      {"id":"marker","aliases":[],"span":{"source":"toy-glossary","revision":"r1","locator":"L3","excerpt":"Marker: label on a card."}},
      {"id":"holder-insert","aliases":[]}
    ],
    "subclasses":[["card","tray"],["tray","card"]],
    "relations":[{"term":"routes","domain":"card"},{"term":"labels","domain":"marker","range":"card"}],
    "edges":[
      {"term":"routes","from":"card","to":"tray","span":{"source":"toy-ledger","revision":"r1","locator":"L1","excerpt":"Card is routed to tray."}},
      {"term":"labels","from":"marker","to":"card","span":{"source":"toy-ledger","revision":"r1","locator":"L2","excerpt":"Marker labels card."}}
    ],
    "queries":[{"id":"route-placement","term":"routes","from":"card","to":"tray","hierarchy":["card"]},
      {"id":"marker-placement","term":"labels","from":"marker","to":"card"}]
  },
  "directionCase": {
    "revision":"r3","subclasses":[],
    "relation":{"term":"routes","domain":"tray","range":"card"},
    "edge":{"term":"routes","from":"tray","to":"card","span":{"source":"toy-ledger","revision":"r3","locator":"L1","excerpt":"Tray routes card."}}
  },
  "patterns": [
    {"id":"bench-buffer","label":"Sorting buffer","span":{"source":"bench-notes","revision":"r1","locator":"L7","excerpt":"A holding slot with one operator."},"conditions":{"operator-count":1,"holding-slot":"reserved"}},
    {"id":"desk-buffer","label":"Sort buffer","span":{"source":"desk-notes","revision":"r2","locator":"L7","excerpt":"A holding slot shared by two operators."},"conditions":{"operator-count":2,"holding-slot":"shared"}}
  ],
  "transfer": {"source":"desk-notes","revision":"r2","locator":"L7","proposedConditions":{"operator-count":2}}
}
```

<a id="necessity-sufficiency-contrast"></a>

## Necessity and sufficiency contrasts

Use removal to ask whether a component was needed in a specified successful configuration. Use isolated addition to ask whether the component can produce the outcome from an unsuccessful configuration without its partner. One contrast does not answer both questions.

### Frozen toy rule

Each state has three bits, in order `ABC`: focal component `A`, partner `B`, and override `C`. A bit is `1` when that factor is on. The toy outcome is on if `(A AND B) OR C` is true. The rule and outcome definition stay fixed throughout. These are model evaluations, not observations or evidence of real-world causality.

| Question about A | From → to | Held fixed | Outcome | Judgment |
| --- | --- | --- | --- | --- |
| Removal: does turning A off lose the outcome? | `110` → `010` | `B=1`, `C=0` | on → off | Necessary in this configuration |
| Isolated addition: does turning only A on produce the outcome? | `000` → `100` | `B=0`, `C=0` | off → off | Not sufficient alone here |
| Confounded removal | `110` → `011` | `B=1` | on → on | Unknown: C also changed |
| Confounded isolated addition | `000` → `101` | `B=0` | off → on | Unknown: C also changed |

Check the selected endpoints before interpreting the outcome. If any non-focal factor changed, leave the affected judgment unknown, even if the outcome moved in the expected direction. A different, controlled comparison can answer its own question; it does not repair the confounded record.

### Sensitivity: smallest change that flips the outcome

From `000`, vary only `A` and `B`, keeping `C=0`. Check zero and one change before calling a pair minimal:

| Changes from baseline | State | Outcome |
| --- | --- | --- |
| None | `000` | Off |
| A only | `100` | Off |
| B only | `010` | Off |
| A and B | `110` | On |

`{A, B}` is a minimal flip for this baseline and allowed change set. If `C` were allowed to vary, `001` would already flip the outcome, so the two-factor minimum does not apply to that broader search.

To reproduce these synthetic records from the repository root with Node.js:

```sh
node skills/research-theory-mapping/scripts/check-necessity-sufficiency-contrast.mjs
```

<a id="retrospective-comparison-and-evidence-checks"></a>

## Theory-mapping checks for synthetic records

Use these examples when an R12 theory map needs provenance, a comparison gate, or a clear next evidence request. From the repository root, run:

```sh
node --test test/research-theory-mapping/scripts/check-retrospective-comparison-and-evidence.test.mjs
```

The tested functions live in `scripts/check-retrospective-comparison-and-evidence.mjs` within this skill. Fixtures are embedded in the focused test. The module consumes small, caller-prepared synthetic records; it does not retrieve sources or infer that declared metadata is true. Cite a source ID, revision, pinpoint and excerpt. Missing records cannot support a finding, and a proposed contrast is not an observation.

### F-12296da1db51eb67

| Criterion | Original fixture observation | Consolidated check |
| --- | --- | --- |
| `5010af7c…` | One notebook states that a cue comes before sorting; another says the cue might reduce rechecks. Neither states that it causes sorting. | The graph emits separate explicit and speculative typed edges, each with a locator and uncertainty, and rejects the unsupported causal edge. |
| `0a397a98…` | Lab queue turnaround falls from 12 to 8 hours alongside a staffing change and a proposed triage explanation. Another April period records 8 hours without those changes. Hold the procedure revision until matched contrasts separate triage from staffing. | Retain the cited concurrent change and countercase. A window mismatch blocks comparison; aligned records support review only, and wider transfer is unsupported. |
| `586e80ef…` | Five-week counts of 18 and 32 use 7- and 30-day attribution windows, respectively. A separately cited recount aligns the second window to 7 days without replacing the countercase. | Block the original comparison; retain the concurrent change and April countercase, and leave wider transfer unsupported even after alignment. |
| `994efbe9…` | Two April records use different protocol revisions and sample mix changed. A common revision or evidence of equivalence, plus matched sample mix, would be needed before considering transfer. | Do not pool across revisions; cite the concurrent change and matched April countercase, also block a window mismatch, and leave wider transfer unsupported. |

For the retrospective, look for a matched comparison where triage changes but staffing and intake mix do not. A complementary contrast would vary staffing while holding triage fixed. A same-season countercase may show that the improvement was not unique to the focal period; it does not identify its cause. Retain dated records and the decision revision separately from any proposals.

### F-82ffa2c7392acf29

| Criterion | Original fixture observation | Consolidated check |
| --- | --- | --- |
| `87067821…` | The fictitious North Reed majority and dissent have the same decision date but different pinpoints; later South Fen commentary is outside the focal jurisdiction. | Retain authority roles, dates and pinpoints without implying that any authority is currently valid or advising a party. |
| `abc12c21…` | A toy proof uses nondecreasing order to guarantee the first item is a minimum; `[1, 4, 2]` violates that premise. An exact-input replacement record lets the checker verify both first-versus-rest comparisons. | Withhold the guarantee before replacement evidence. Revalidate the property for that finite input only, not for unordered lists generally. |
| `d2008972…` | In a simulated learning task, remove the prompt while holding practice fixed: the prompt-dependent account predicts more rechecks; the practice-only account predicts no change. | Rank that proposed independent comparator ahead of a toy subgroup extension. The plan is unperformed and cannot support transfer to classrooms. |
| `3819affc…` | Two approved passages refer to the same card as “Cue” and “Reminder”; “Tab” could mean the card or a workspace tab. | Resolve only verified aliases, reject the ambiguous endpoint, and retain the exact passage excerpt and pinpoint for each typed edge. |

The graph checks reviewed annotations against approved passages. Approval means inclusion in this local synthetic fixture, not permission to collect data or run a study. The matrix classifies supplied fictitious materials without checking a legal database. The evidence register ranks declared plans, not observed effects or verified independence.

<a id="source-bound-relations-and-arguments"></a>

## Review source-bound relations and arguments

Run this synthetic R12 exercise offline from the repository root:

```sh
node --test test/research-theory-mapping/scripts/check-source-bound-relations-and-arguments.test.mjs
```

The companion `scripts/check-source-bound-relations-and-arguments.mjs` exports `reviewRelations` and `reconstructArgument`. Both consume in-memory annotations made by a reviewer. Neither extracts meaning from prose or retrieves sources. Supply a `sources` array with one `{ sourceId, revision, locator, passage }` row per located passage. Each `refs` array contains `{ sourceId, quote }` entries. The checker looks for the exact quote in that passage and attaches the revision and locator; it cannot verify the annotation's interpretation or the source's authenticity. A missing or mismatched quote blocks a located record rather than inventing evidence.

### Relation evidence map

1. Give each referent its own `{ id, label, kind, refs }`. For example, the same word *bank* can label a row of drawers or a lender. Record an alias proposal as `{ id, subject, object, revisions }` with ordered `{ status, reason, refs }` entries. Keep the proposal and subsequent rejection, or leave the identity unresolved. Neither decision rewrites entity identifiers.
2. Annotate a relation with `{ id, subject, object, type, scope, decision, reason, reports }`. For example, the drawer passage can support `part-of` from the drawers to the cabinet. A joint inventory listing can support a scoped, undirected `association` if it actually reports co-listing. Mere co-mention is unresolved. Record alternative typings and why they were rejected; rejecting a causal typing is not proof that there is no causal effect.
3. For each report, record `{ id, target, stance, cohort, refs }`. Use `target: 'link'` when it addresses the relation, or `target: { endpointId }` for an endpoint-only report. Mark the stance `supports`, `ambiguous`, or `rejects` relative to the proposed type. An endpoint measurement is indirect even if the reviewer marked it supportive. Group link reports with the same known cohort identifier and mark repeats as dependent. Different or missing labels do not establish independence.
4. Read `review` for reviewed, rejected and unresolved candidates and their evidence. `asserted` includes only approved `part-of` or `association` edges with direct supporting evidence and no direct rejecting report. In this exercise, `causes` is review-only, even if someone declares approval. These are reviewer-approved exports, not verified facts.

### Source-bound argument reconstruction

Start with a passage such as “The latch is engaged. So the drawer is secure.” Cite that passage for the **inferred**, not quoted, premise “If a latch is engaged, the drawer is secure.” Supply the premise's `reading` as `{ text, scope, refs }`. Record `objection`, `reply`, and `counterexample` as separate `{ text }` annotations. A broken latch is a hypothetical challenge to the premise, not an observed failure. An alternate meaning of *secure* is an interpretive objection; narrowing the word's meaning is a proposed reply, not proof.

Pass `logic: { antecedent: 'engaged', consequent: 'secure', premise: 'engaged', conclusion: 'secure' }` for the conditional and two atomic statements. The checker enumerates the four valuations and returns entailment under that encoding, or a valuation that satisfies the premises but not the conclusion. It does not check whether the encoding matches the prose. Validity under the encoding does not establish the contested premise or soundness.

Keep `specialistChecks` separate, with `{ date, scope, query, result, refs }` for each dated local check. The fixture's mock glossary distinguishes “held in place” from “protected against access” and settles neither reading. An empty log is allowed; even a populated synthetic log leaves external verification open. No specialist search, observation, or study is executed by the checker.

<a id="structural-analogy-transfer"></a>

## Structural analogy transfer record

Use this synthetic R12 exercise to check whether a proposed mapping preserves the source relations and constraints in a named target regime. A match gives you a candidate for a fit test, not evidence that the mechanism works in the target. Check each regime separately rather than pooling compatible and incompatible conditions.

### Record both spaces before comparing them

For each space, list `roles`, `goals`, `constraints`, `dynamics`, `projectionCandidates`, `relations`, and `omittedFeatures`. Keep the source and target inventories separate so someone can reconstruct either without looking at the correspondence. A relation is a directed `{ from, to, kind, invariant }` record; `constraints` maps keys to exact string values. List required source relations and constraints, not incidental similarities. Use `omittedFeatures` to say what the abstraction intentionally leaves out (for example, token color).

In a version 1 input, supply `regime`, `source`, `target`, and a `correspondence` from source roles to target roles. Add `alternatives` as an array of other candidate correspondences if there are plausible alternatives. The checker compares only the candidates supplied. It keeps both the required and expected target relations and any forward or reversed target matches, even for rejected candidates. `structure` is the selected candidate if exactly one is compatible, or the primary candidate for inspection otherwise. `selection` distinguishes selection, ambiguity, and no compatible candidate.

Add `requirements` for capabilities, such as paired calibration records, and a target `capabilities` map of booleans. An absent key stays open; `false` documents unavailability. For relation absence, set `target.relationInventoryComplete: true` only when the synthetic target inventory is complete for the named regime. Otherwise an unlisted interface stays open. For a source `sampling: independent-draws` requirement, optional target `draws` rows (`id`, `origin`) expose reused underlying draws in the toy record. Repeated origins block unadjusted transfer; distinct origins and equal values do not establish independence. This is not a general correlation estimator.

### Keep the prediction separate from the result

Write `mechanismLimits` to delimit where the rule is expected to apply. A `contrast` records `condition`, `observable`, `transferPrediction`, `rivalPrediction`, and `invalidatingOutcome`. In this two-outcome toy format, the latter matches the rival prediction and differs from the transfer prediction. For example, for a token handoff, keep arrivals fixed and compare the predicted handoff round when the desk closes early: arrival round versus next round. A next-round result would count against extending the same-round rule to that regime. Record a `competingAnalogue` and `nextFitTest` when helpful (for example, compare a calibration-free rank method against a synthetic reference table). Neither field triggers outreach or execution.

`functionalTransfer` is `blocked` if all supplied mappings have a known incompatibility or a required capability is unavailable; it is `open` if the mapping is unresolved or a needed declaration is missing. A unique compatible mapping with all declared requirements available is still `unverified`. Missing proposals stay null, proposed tests stay `unperformed`, and observations stay `open`. The record does not establish causality, evidence in humans, clinical validity, authorization, or tool execution.

### Replay the examples

From the repository root:

```sh
node --test test/research-theory-mapping/scripts/check-structural-analogy-transfer.test.mjs
```

The suite supplies the version 1 toy records to `assessTransfer` in `scripts/check-structural-analogy-transfer.mjs`. It checks the original cases (regime, timing, capacity, calibration, sampling, alternative mappings, missing interface, and explicit omissions) separately from each unit's shared direction-reversal check.

<a id="theory-mapping-record-checks"></a>

## Theory-mapping record checks

Run from the checkout root. The checker reads one version-1 JSON record on stdin and prints a receipt. It neither writes research records nor executes a proposed action.

```powershell
'{"version":1,"operation":"revisePrinciple","input":{"principle":"First request gets the study room","observations":[{"source":"fictional desk log","revision":"1","locator":"row 4","excerpt":"Two groups requested the room."}],"countercase":{"challenge":"The later group has no alternative slot","evidence":{"source":"fictional desk log","revision":"1","locator":"row 5","excerpt":"Only one slot worked for the evening group."}},"revision":"Consider availability before request order","tradeoff":"A priority exception may make allocation less predictable"}}' | node skills/research-theory-mapping/scripts/check-theory-mapping-records.mjs
```

Run the shared fixture checks from that same directory with `node --test test/research-theory-mapping/theory-mapping-records-and-structural-transfer.test.mjs`. All examples are invented administrative or educational records.

### Inputs and receipts

A named locator has `source`, `revision`, `locator` and `excerpt`. For mechanisms, path receipts and the ordered why trace, also supply `start` and `end` (zero-based, end-exclusive UTF-16 offsets) and matching `sources` with `id`, `revision`, `text`. An exact span confirms the quoted text and revision in supplied data, not the author's inference, the source's authenticity or its relevance. Elsewhere the checker carries supplied locator metadata without comparing it to a source body.

- **`drillWhy`** takes the existing `causalEvidenceMap` record and `steps` in effect-to-upstream order (`from`, `to`, `evidence`). The source is shared with the baseline map. Keep joint-AND toy contrasts distinct from independent rival routes. Stop at the first unanchored step; later links are not reached and never justify a root claim.
- **`reviewMechanism`** takes typed `nodes`, versioned `sources` and directed `claims` with `id`, `from`, `to`, optional `mechanism`, `sign` (`1`, `-1` or null), `delay` (nonnegative, in a common caller-declared unit), and `evidence` items (`type`, `stance`, `ref`). Type is a reviewed annotation: `direct`, `asserted`, `inferred` or `correlation`; stance is `supports` or `contradicts`. Correlation-only and stale spans cannot create a causal edge. Keep support and counterevidence separate. `sufficiency` is a separately anchored verdict (`verdict`, `ref`), not implied by observation. Supply ordered edge IDs as `claims` on each path or loop; unresolved claims qualify the path, and an unknown or disputed sign makes the loop indeterminate. Optional projections declare `kind` (`intended` or `unintended`), `outcome`, `assumptions` and an ordered path. Projection receipts distinguish observed inputs from untested downstream steps and do not claim a forecast was observed.
- **`reviewStructure`** takes `nodes` (optional `function` and `evidence`) and `links` (`id`, `from`, `to`, `type`, `evidence`). Direct links can be `subsumption` (child to parent), `part-of` or `depends-on`. Only evidenced subsumption participates in inference; edges incident to a subsumption cycle are quarantined for hierarchy analysis. Depth is the minimum supported distance to a declared hierarchy root, or null. Orphans have no evidenced incident link. A proposed dependency without a locator is unresolved.
- **`graphPathReceipt`** takes a graph `release`, its `sources`, directed `edges` and an ordered list of edge IDs in `path`. Every hop keeps its distinct meaning (`cites` or `supports`), even when it has no exact span and is unverified. A support edge also needs `reviewed: true` in the supplied record. Neither edge type implies broader relevance.
- **`theoryCodeTrace`** takes `factors`, `branches` and `links` keyed by factor and branch ID, with `code` and `premise` locators. Gaps are reported in both directions regardless of the supplied `happyPath` result. The checker neither runs that test nor verifies a code revision independently.
- **`reviewAnalogy`** wraps the existing structural transfer check (`transfer`), including direction and timing invariants and an unperformed predictive contrast. For a `blend`, also supply `factors`, `outcomes` for the existing toy blend check, and supported `projections` (`factor`, `feature`, `evidence`, `limit`). A property already present in either source is not emergent in the toy comparison; supported projections and their limits remain visible.
- **`discriminateRivals`** takes `facts` with unique `id`, source `origin`, `role` (`observed` or `held-out`), `possible` outcome codes, actual `outcome` and `evidence`. Models declare `inputs` by fact ID, `predictions` by fact ID (`allows`) and `limits`. A differently labeled fact with the same origin is not independent. Coverage requires an independently sourced held-out match under a prediction that ruled out at least one declared alternative; a missing prediction is untested. This compares supplied predictions, not whether a model was really frozen before evaluation.
- **`reviewRetrospective`** extends the matched-window ledger. Supply focal, comparator and countercase rows, the focal and concurrent changes, and a separately located dated `earlierTrend`. For the held-out rival check, include the countercase's different `site` and `heldConstant` factor and locator. A same-season countercase is not by itself evidence of wider transfer. The base ledger expects observation sources with `id` in place of `source`.
- **`glossaryWriteback`** takes `entries`, `proposals` (`id`, `term`, ordered `surfaceForms`, `sourceLinks`) and an externally supplied `approval` record (`id`, `binding`). The library's `glossaryBinding(proposal)` computes a content fingerprint over the selected proposal; it is not authorization. Store an actual approval separately in a trusted workflow, then pass it with the pending proposal. On any binding mismatch the prior entries come back unchanged. On a match the result is a selected-entry update preview with prior source links retained. No file write, human approval or publication is performed by the checker.
- **`revisePrinciple`** keeps the original observations, the countercase and the changed principle separate, with the remaining trade-off marked unresolved. The result is an argument revision record, not a compliance decision.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Theory mapping: synthetic comparison fixtures](#model-blend-taxonomy-and-ontology-fixtures)
- [Review source-bound relations and arguments](#source-bound-relations-and-arguments)
- [Structural analogy transfer record](#structural-analogy-transfer)
- [Theory-mapping checks for synthetic records](#retrospective-comparison-and-evidence-checks)
- [Synthetic theory-mapping handoffs](#argument-rival-and-causal-handoffs)
- [Theory-mapping record checks](#theory-mapping-record-checks)
