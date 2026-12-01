# research-protocol-review references

Worked examples and method guides for the research-protocol-review skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="aggregate-readiness-and-obligation-receipts"></a>

## Protocol desk review: three evidence checks

These are fictional aggregate statistics and document metadata for educational and administrative records. Pin the reviewed revisions, report the findings separately from feasibility and authority, and leave unobserved outcomes open, as in the timing-review handoff. This check neither runs an analysis nor approves any work.

- **Aggregate evidence readiness.** Use the declared primary family, not every direction with a result. List missing direction inputs, unresolved compatibility and overlap checks, invalid recorded assumptions, and ambiguous alignment. Do not harmonize ambiguous rows or promote sensitivity-only rows. Opposite signed sensitivity estimates in the same recorded context flag disagreement, not a basis to select an estimate. Two source records make a desk appraisal possible even when causal interpretation is blocked; the scope is a description of the supplied aggregate records only. The general identification and sensitivity handoffs remain appropriate for their own records; this profile adds direction-specific input and evidence roles, and compares multiple sensitivity rows without running estimators.
- **Allocation and follow-up metadata.** Use only the supplied protocol and plan annotations. A record indicating allocation was known before enrollment flags foreknowledge. A look absent from the plan’s prespecified IDs is exploratory. Count a recorded censoring separately from an event and leave an unknown code unclassified. The statistical survival replay remains separate: this is a classification of document metadata, not a risk-set analysis or a recommendation.
- **Requirements crosswalk.** Compare each obligation’s expected months and required coverage item against exact receipt revisions cited by that obligation. Evidence can be shared, but coverage, owner and recorded decision remain per obligation. Preserve a missing month and report an out-of-scope lane as not assessed. The scoped-review and revision-verification checks cover different questions; a receipt match here cannot establish anyone’s authority, close an approval gap, or attest compliance.

Run from the checkout root: `node --test test/research-protocol-review/scripts/check-pinned-protocol-desk-packet.test.mjs`.

```json protocol-desk-review-v1
{
  "schemaVersion": 1,
  "aggregate": {
    "plan": "aggregate-plan@1",
    "sources": ["reading-summary@2", "puzzles-summary@3"],
    "directions": [
      {"id":"reading-to-puzzles", "role":"primary", "from":"reading", "to":"puzzles", "inputRefs":["reading-summary@2","puzzles-summary@3"], "population":"noncomparable", "overlap":"unknown", "compatibility":"unreported", "assumption":"invalid"},
      {"id":"puzzles-to-reading", "role":"exploratory", "from":"puzzles", "to":"reading", "inputRefs":["puzzles-summary@3",null], "population":"unreported", "overlap":"unknown", "compatibility":"unreported", "assumption":"unreported"}
    ],
    "results": [
      {"ref":"main-summary@1", "direction":"reading-to-puzzles", "role":"primary", "alignment":"aligned", "context":"toy-points-v1", "estimate":0.2},
      {"ref":"ambiguous-summary@1", "direction":"reading-to-puzzles", "role":"primary", "alignment":"ambiguous", "context":"toy-points-v1", "estimate":0.3},
      {"ref":"alternate-positive@1", "direction":"reading-to-puzzles", "role":"sensitivity-only", "alignment":"aligned", "context":"toy-points-v1", "estimate":0.1},
      {"ref":"alternate-negative@1", "direction":"reading-to-puzzles", "role":"sensitivity-only", "alignment":"aligned", "context":"toy-points-v1", "estimate":-0.2}
    ]
  },
  "trial": {
    "protocol":"reading-club-protocol@2", "plan":"reading-club-plan@1",
    "allocation":{"ref":"allocation-note@1", "visibility":"known-before-enrollment"},
    "prespecifiedLooks":["planned-look"],
    "recordedLooks":[{"id":"extra-look", "ref":"review-minutes@2"}],
    "followUp":[{"ref":"status-note-a@1", "code":"censored"},{"ref":"status-note-b@1", "code":"event"}]
  },
  "crosswalk": {
    "schedule":"office-review-calendar@4",
    "receipts":[
      {"ref":"control-test-jan@2", "period":"2027-01", "covers":["checklist-filed","register-checked"]},
      {"ref":"control-test-mar@1", "period":"2027-03", "covers":["checklist-filed","register-checked"]}
    ],
    "requirements":[
      {"id":"checklist", "lane":"in-scope", "owner":"records-desk", "authority":"records-chair", "recordedDecision":"review-requested", "periods":["2027-01","2027-02","2027-03"], "coverage":"checklist-filed", "cites":["control-test-jan@2","control-test-mar@1"]},
      {"id":"register", "lane":"in-scope", "owner":"oversight-desk", "authority":"oversight-chair", "recordedDecision":"not-recorded", "periods":["2027-01","2027-02","2027-03"], "coverage":"register-checked", "cites":["control-test-jan@2","control-test-mar@1"]},
      {"id":"unrelated-lane", "lane":"out-of-scope", "owner":"facilities-desk", "authority":"facilities-chair", "recordedDecision":"not-recorded", "periods":[], "coverage":"room-register", "cites":[]}
    ]
  }
}
```

<a id="documentation-timing-and-challenge-review"></a>

## Protocol desk-review packet

Use this packet alongside the protocol review when the inputs are held, versioned records. It covers a fictional document inventory, classroom exercise, timestamp register, administrative procedures, and synthetic reviewer briefs. It does not establish compliance, verify access or independence, approve an SOP, or authorize execution.

From the checkout root, replay the shared fixture:

```sh
node --test test/research-protocol-review/scripts/check-desk-review.test.mjs
```

The fixture imports `skills/research-protocol-review/scripts/check-desk-review.mjs`. The functions accept in-memory records; they do not fetch files, perform proposed tests, or contact reviewers. The owner's existing pilot handoff still governs exact-candidate closure. The check uses owner-local helpers that mirror the peer-review line/digest locator and decision-memory review staging. The fixture still uses the peer-review locator as an independent reference. The data-preparation event-window checker chooses surrounding trading sessions for a single timestamp; it does not resolve multiple captures of a composite event. The existing revision-verification dissent replay checks an unresolved repair sequence, not the evidence for a proposed retraction.

### Documentation and comprehension

- `documentationCrosswalk`: Pin the supplied requirements revision. For each clause, record its locator, applicability, and either expected record revisions or the rationale for exclusion. In the fixture, the held manual revision is stale, a register is missing, one exclusion lacks a rationale, and another remains unresolved. Keep the justified digital-only exclusion and the current inventory. Remediate missing or obsolete records and unresolved applicability first, then follow up on missing exclusion rationales. Return a local review list, not a certification or regulatory disposition.
- `comprehensionCheck`: Give it named exclusion rules and question IDs referencing those rules. For this narrow question type the pinned source must literally say `Exclude records where <label> is <value>.`; the answer and rationale come from that line. It renders its own prompts and rejects an undeclared rule, an arbitrary prompt, or stale evidence. Distribute only `learner` before the exercise; keep `key` separate for review afterward. No delivery or learner outcome is observed.

### Timing and procedure revisions

- `endpointPreflight`: Pin an inclusive UTC window and the expected source registers for each component. Check every supplied capture against the window. The toy composite checks whether at least one component is in the window when all captures are complete and agree within each component. Conflicting or missing captures route to adjudication and leave the composite value unset, even if another component agrees. No clinical classification or adjudication is performed.
- `procedureRevision`: Preserve the notes in source order with step IDs, locators and control IDs. When revising, retain the predecessor, owner, proposed effective date and change rationale. Changed text, position or control adds a deviation and reopens the affected control on the new revision. Keep a missing reviewer role visible; a decision for the prior revision does not count for the current one. Even a matching decision record is not verified approval, and the checker never activates a procedure.

### Challenge ledger

Record the original judgments and each round before making the recommendation. `challengeLedger` retains the synthetic roles' judgments and dissent alongside the supplied recommendation. Staging labels describe only declared timing and isolation. A request to retract a finding without new evidence leaves it open. A request with a new, exact source location and supplied rationale records a proposed change; locating a passage does not prove the rebuttal's substance. The fixture schedules the least-cost predeclared test tied to the blocking assumption and records what result would change the verdict. It does not perform that test or establish access. The decision owner still has to review the recommendation and evidence; no role output counts as human sign-off.

<a id="integrity-and-proposal-preflight-fixture"></a>

## Protocol review: grouped desk fixture

These records describe a fictional education-office review packet. The early-safety objective, response endpoint, and spontaneous-report groups are document labels only. No clinical recommendations, procedure execution, data collection, access verification, or authority decisions are part of the check.

Compare source values at the listed locations before routing the finding. A missing field is reported at its expected path with a null value. SHA-256 pins refer to each supplied JSON record serialized with `JSON.stringify`, not to external source bytes. The preregistration chronology receipt refers to the serialized registry projection passed to the existing chronology checker, not to verified access or registration activity.

- **Integrity:** route consent scope, conflicting codes, and non-prespecified exclusions to their respective owners. Retain the source observations separately instead of computing a pass score.
- **Crosswalk and comparability:** match declared endpoint type to the stage/objective rubric and locate an absent progression rule separately. Hold a coordinate comparison for a release mismatch or incomplete coverage; record the common signal without a causal interpretation. Keep raw and deduplicated group counts and refuse pooling when dictionary or denominator definitions do not match. The report records signals only, not incidence.
- **Frozen plans:** compare the split-control field to the pinned rubric, keep both plan revisions and dissent, and stop adding revision rounds at the recorded cap. The owner-local review projection mirrors decision-memory dissent handling; it does not authenticate independence or disclosure.
- **Preregistration preflight:** reuse `check-chronology.mjs` for declared timing. Compare the pinned registry and analysis plan (PAP) separately for randomization/power unit, missing rules, primary-outcome coverage, and unclassified tests. A clean metadata check does not establish readiness.
- **Proposal handoff:** the existing versioned proposal fixture already covers subject-scoped staleness and separates an approved problem from procedures. This replay joins those distinctions to recorded review conditions, a retained rejection, candidate claim IDs, and a limited run list. Each run uses one slot; rank descending by supplied discriminating value, breaking ties by input order. A ranked run only qualifies as planned evidence if its test and comparator match the claim's specified minimum. A changed subject requires fresh review and a missing stop condition is a separate blocker. Retained decisions are historical records; nothing grants permission.

Run from the checkout root: `node --test test/research-protocol-review/scripts/check-preflight-handoff.test.mjs`. The companion still invokes the separate preregistration chronology checker to generate the receipt; the protocol-review module takes the receipt as input.

```json protocol-review-4-v1
{
  "integrity": {
    "consent": {"id":"consent-note","revision":"1","state":"unresolved","note":"Does the classroom consent note cover reusing the coded exercise summaries?"},
    "coding": {"id":"coder-log","revision":"3","item":"Exercise E7, category line","judgments":[{"coder":"first coder","code":"navigation","quote":"The label was hard to find."},{"coder":"second coder","code":"wording","quote":"The label was hard to find."}]},
    "exclusions": {"id":"exclusion-log","revision":"2","rule":"Exclude only duplicate exercise sheets.","rows":[{"id":"E7","removed":true,"prespecified":false,"reason":"Contrary to the expected result."},{"id":"E8","removed":true,"prespecified":true,"reason":"Duplicate."}]}
  },
  "objective": {
    "protocol": {"id":"document-card","revision":"2","stage":"early","objective":"Early safety objective","endpoint":{"kind":"response","label":"Response endpoint"}},
    "rubric": {"id":"type-crosswalk","revision":"1","stage":"early","objective":"Early safety objective","endpointKind":"safety"}
  },
  "comparability": {
    "summaries": [
      {"id":"summary-A","revision":"4","coordinateRelease":"map-A","coverage":"complete","reportedSignal":"marker 7"},
      {"id":"summary-B","revision":"2","coordinateRelease":"map-B","coverage":"partial","reportedSignal":"marker 7"}
    ],
    "reports": [
      {"id":"mock-drug-group-A","revision":"1","dictionary":"event-index-A","denominator":"reports received","raw":48,"deduplicated":43},
      {"id":"mock-drug-group-B","revision":"2","dictionary":"event-index-B","denominator":"reports received","raw":37,"deduplicated":29}
    ]
  },
  "comparison": {
    "plans": [
      {"id":"plan-A","revision":"2","aim":"Compare fictional exercise labeling summaries","methods":{"splitGuard":"Keep each synthetic class together in one split."}},
      {"id":"plan-B","revision":"1","aim":"Compare fictional exercise labeling summaries","methods":{}}
    ],
    "rubric": {"id":"plan-rubric","revision":"1","leakage":"Specify a split safeguard for related synthetic sheets.","revisionCap":1},
    "revisions": [{"number":1,"planId":"plan-A","previousRevision":"1","currentRevision":"2"}],
    "dissent": [{"planId":"plan-B","revision":"1","note":"First reading treats the omission as blocking."},{"planId":"plan-B","revision":"1","note":"Second reading asks whether the summary is descriptive only."}]
  },
  "preflight": {
    "registry": {"id":"exercise-registry","revision":"reg-1","recordedAt":"2031-03-10T00:00:00Z","outcomes":[{"id":"accuracy","measure":"label accuracy"},{"id":"duration","measure":"label duration"}]},
    "amendment": {"id":"exercise-registry","revision":"reg-2","recordedAt":"2031-03-12T00:00:00Z","reason":"Administrative note only.","outcomes":[{"id":"accuracy","measure":"label accuracy"},{"id":"duration","measure":"label duration"}]},
    "outcomeAccessAt":"2031-03-09T00:00:00Z",
    "pap": {"id":"exercise-pap","revision":"pap-7","allocationUnit":"cluster","clusters":8,"powerUnit":"individual","primaryOutcomes":["accuracy"],"secondaryTests":[{"id":"annotation-count"},{"id":"label-spread"}]}
  },
  "handoff": {
    "prior": {
      "id":"labeling-proposal","revision":"7","problem":"Reduce labeling backlog in the fictional class archive.","outcome":"completed labels per shift","framework":"Compare the same fictional archive snapshots.",
      "methods":{"description":"Compare a single queue in two toy archive snapshots.","components":[{"id":"queue"}]},
      "stop":"Stop at the end of the pinned snapshot pair.",
      "claims":[
        {"id":"Q-1","baseline":"unmodified queue","minimumTest":"matched snapshot comparison"},
        {"id":"Q-2","baseline":"frozen count manifest","minimumTest":"manifest parity check"},
        {"id":"Q-3","baseline":"unchanged timestamp log","minimumTest":"timestamp reconciliation"}
      ]
    },
    "reviews":[{"subject":"problem","decision":"approved"},{"subject":"framework","decision":"approved"},{"subject":"methods","decision":"approved-with-condition","condition":"Keep the unmodified queue as the comparator.","checks":["match snapshots","verify comparator"]}],
    "alternatives":[{"id":"N-1","proposal":"Optimize notice popularity instead of archive backlog.","decision":"rejected","reason":"Changes the problem."}],
    "runs":[
      {"id":"trial-time","claimId":"Q-3","value":1,"baseline":"unchanged timestamp log","test":"timestamp reconciliation"},
      {"id":"trial-count","claimId":"Q-2","value":2,"baseline":"frozen count manifest","test":"manifest parity check"},
      {"id":"trial-main","claimId":"Q-1","value":3,"baseline":"unmodified queue","test":"matched snapshot comparison"}
    ],
    "budget":2
  }
}
```

<a id="plan-rehearsal-and-versioned-evidence-checks"></a>

## Held protocol review checks (R20)

Use these desk checks with exact, locally supplied records. They complement the owner's pinned revisions, finding ledger and independent closure review; they do not replace them. The checkout fixture uses only fictional administrative and educational records. Nothing here registers a plan, grants access, approves work, interprets a clinical protocol, or verifies an identity or disclosure.

### Plan rehearsal and prospective evidence

- **Pre-analysis plan.** Pin the plan, instrument and rehearsal worksheet. Before freeze, confirm that the outcome field maps to actual worksheet codes, including a separate missing code, and that a named multiplicity family covers the declared contrasts with a named adjustment. Missing or unmapped codes and an incomplete family block the rehearsal. The toy quiz uses available-case mean when missingness is at or below 25% and available-case median above it. Rehearse the threshold and the triggered fallback with different seeded worksheets. Compare the recorded estimator with the estimator derived from the frozen rule for that worksheet. A different choice at or after declared outcome access is a deviation, even if that estimator is permitted in another branch. Timestamps are supplied declarations, not observed access. A real independent reviewer still needs to implement the frozen plan from the instrument and worksheet and record the exact candidate and verdict.
- **Prospective evidence table.** Preserve both rounds of the toy archive-lookup dialogue, the narrower conditional claim, and the rival explanation. List the exact wording allowed for each of three possible results; the overlap result leaves both explanations open. Rank proposed replays by the number of explanations they could uniquely favor, then by lower cost. This checks a supplied decision table, not the validity of its inferences or the results of an experiment.

The neighboring `research-preregistration` design-matrix and chronology checkers cover declared design links and changed outcome measures, respectively. Neither rehearses an estimator from worksheet encodings or compares that result to a later estimator choice. Use them for their existing handoffs, not as proof of implementability or timing provenance.

### Scope and versioned evidence

- **Borderline feature.** Cite both conflicting histories by revision and location; do not infer a verdict from their order or from a proposed edit. Compare a separately supplied edit record and its candidate to the pinned section list. The selected section must match the recorded replacement exactly, and all other sections and their order must be unchanged. The fixture verifies only this comparison. The owner verdict and real edit authority remain pending.
- **Expense answer.** Use the owner-local helper that mirrors the literal-span verifier in `research-evidence-extraction`. Match the held policy ID, revision and text digest before citing the expense cap. Record the exact excerpt and its half-open Unicode code-point span. A missing answer stays unknown: no parking policy, entitlement or exclusion is inferred. This is a narrow literal check, not a search or general question-answering engine.
- **Snapshot provenance.** Select the requested `(persistent ID, revision)` from held citation-only records, never from latest-by-default. Do not choose among duplicate matches. Compare the requested author revision, retain the selected record digest, and flag missing credit, conflicting attributions and references to absent label IDs. These labels describe an administrative intake document; no procedure text is loaded or executed. The neighboring held citation audit can compare bibliographic candidates, but does not bind this requested revision to its internal reference labels.

### Calendar and count checks

- **Window metadata.** Convert exact UTC instants to dates in the declared timezone; the local baseline is day zero. Apply inclusive local calendar-day bounds, not elapsed 24-hour offsets. Reject ambiguous local timestamps and invalid calendar dates rather than guessing. Mark a held follow-up early, late, in window, or not held. This does not schedule visits.
- **Report metadata.** Preserve raw rows and count each case key once within its recorded stratum. Conflicting stratum assignments require review. Check dictionaries, eligibility and denominator bases before allowing a pooled comparison. A raw count lead can disappear after deduplication; neither layer supports incidence, risk or causation. These are invented queue-report counts, not a safety analysis.

Run the shared acceptance fixture from the checkout root:

```sh
node --test test/research-protocol-review/scripts/check-held-review-records.test.mjs
```

A passing fixture would establish the behavior of these local checks on the supplied records only. It would not close a review finding or establish independent observation, actual access, authorization, or permission to disclose.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Versioned proposal review handoff](#versioned-proposal-review-handoff)
- [Protocol desk review: three evidence checks](#aggregate-readiness-and-obligation-receipts)
- [Protocol desk-review packet](#documentation-timing-and-challenge-review)
- [Held protocol review checks (R20)](#plan-rehearsal-and-versioned-evidence-checks)
- [Protocol review: grouped desk fixture](#integrity-and-proposal-preflight-fixture)

<a id="versioned-proposal-review-handoff"></a>

## Versioned proposal review handoff

Use this desk check before forwarding a revised proposal to experiment design. It extends the proposal comparison with separate review subjects, scope dispositions, a small experiment budget, and explicit prerequisites. The example is fictional; its approvals and reviewer labels are modeled records, not verified identities or authority. No experiment is performed.

1. Freeze Part 1 (question, bottleneck, scope, outcome, and non-goals) and the original claim IDs. Pin the reviewed revision before receiving the candidate. Keep the previous revision and ledger read-only; never transfer a prior disposition to edited content.
2. Assemble Part 2 with separately reviewed framework, plain-language procedure, and introduction, alongside related work and its citation queue. For each approval, record the exact subject digest. Framework, procedure, and introduction depend on the approved Part 1 digest; related-work citation checks are tracked separately and stay pending until checked. Use the selected proposal language for the confirmation card.
3. Compare scope, bottleneck, and outcome field by field. Bind a drift disposition to the specific old and proposed values and record who made the decision. A documented acceptance of one field does not accept another. Retain rejected changes and rationale (including unnecessary stages). Disposition of a proposal is not approval of a replacement Part 1.
4. Preserve original claim-to-test mappings and comparison baselines as history. Bind the candidate's comparative test and minimum evidence to the current question and, where used, the procedure. A missing comparator leaves the claim incomplete; changed dependencies require a rebind before carrying a validation decision forward. Do not use the historical comparator as a substitute for one missing in the candidate.
5. Reserve the main comparison and rank only necessary diagnostics within the pinned cap. Name the component removed, the claim it diagnoses, and the cost; defer optional work that does not fit. A cost cap is not a stop condition: state the observable event that ends testing even if the cap has not been reached.
6. Return a confirmation card with the Part 1 and Part 2 digests, review and claim states, citation queue, and handoff disposition. A stale review or test mapping, unresolved drift, missing baseline, or missing stop condition withholds the handoff. A clear desk check means only that the record can move to planning review, not that anyone may execute it.

### Fictional baseline: toy queue replay

The toy uses generated replay logs only. The approval states below represent a prior fictional independent review. The bundled tests derive subject digests from JSON-serialized fixture fields and keep the prior pin outside the candidate. If the replay target changes from wait to throughput without a decision, the wait test mapping cannot carry forward. Accepting a narrower replay window does not resolve an outcome swap. A proposed extra ranking stage can be declined while retaining the one-lane comparator in history.

```json proposal-handoff-v1
{
  "part1": {
    "question": "Does swapping the routing rule reduce the median simulated queue wait?",
    "bottleneck": "routing delay",
    "window": "all synthetic shifts",
    "outcome": "median simulated wait",
    "nonGoals": ["No live queues", "No staff evaluation"]
  },
  "part2": {
    "framework": "Compare two routing rules on a frozen replay.",
    "procedure": "Replay the same arrivals and pair each arrival with its service start.",
    "introduction": "This proposal concerns a toy queue, not operational performance.",
    "relatedWork": "Toy comparison note; passage check pending."
  },
  "claims": [
    {"id":"wait", "procedureDependent":true, "test":"paired median contrast", "baseline":"one-lane replay", "minimum":"20 paired synthetic records"},
    {"id":"count", "procedureDependent":false, "test":"arrival-count check", "baseline":"frozen arrival manifest", "minimum":"one complete manifest"}
  ],
  "budget": {"cap":3, "main":2, "diagnostics":[
    {"id":"remove-routing", "claim":"wait", "change":"disable the routing rule only", "reason":"Separate routing from the rest of the replay.", "cost":1, "necessary":true},
    {"id":"repeat-seed", "claim":"wait", "change":"repeat with another seed", "reason":"Optional robustness check.", "cost":1, "necessary":false}
  ]},
  "stop": "Stop after the paired contrast and one routing-removal diagnostic, or if the replay manifest differs from the frozen manifest.",
  "citations": [{"id":"toy-note", "state":"pending"}]
}
```

### Tarjeta de confirmación (ejemplo sintético)

- **Parte 1:** conserva el resumen SHA-256 de la pregunta aprobada sobre la espera en la cola simulada.
- **Parte 2:** conserva las decisiones sobre el marco y la introducción; vuelve a revisar el procedimiento si se añade el cálculo por turno. La cita de los trabajos relacionados sigue pendiente.
- **Entrega a diseño experimental:** retenida hasta revisar el procedimiento y su comparación dependiente. La tarjeta no autoriza la ejecución.

This bilingual example tests a fixture-level language choice; it does not verify language selection or review behavior in any host.

Run from the source checkout root: `node --test test/research-protocol-review/assets/versioned-proposal-review-handoff.test.mjs`.
