# research-qualitative-analysis references

Worked examples and method guides for the research-qualitative-analysis skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="approach-checks"></a>

## Synthetic qualitative review case cards

These are desk checks for the expected handoff, not transcripts or measured results.

### Agreement-oriented codebook coding

Two reviewers independently code 20 of 24 sampled units under codebook revision 3. Four units lack a second rating. An adjudicated table agrees on all 20 paired units, but the pre-adjudication ratings disagree on three.

The handoff preserves both sets of ratings, records double-coded coverage as 20/24, and identifies the four unpaired units as missing rather than agreeing. If it reports a coefficient, it names the calculation and uncertainty method and uses the original paired ratings. It never uses the adjudicated table to claim perfect independent agreement. No coefficient or interval can be calculated from this case card alone.

### Reflexive thematic analysis

In a synthetic interview study about a campus shuttle, one analyst interprets an excerpt as frustration with delays; another takes it as a loss of trust in the timetable. A separate excerpt describes a student making the same trip successfully with a flexible schedule.

The handoff links both readings and the contrasting case to their source locators, records the analysts’ positions, and explains whether the theme was narrowed or split. It does not erase the alternative reading, present the theme as a population estimate, or invent an agreement coefficient.

[Run this case locally](SKILL.md#run-the-synthetic-shuttle-handoff) with the bundled synthetic excerpts and memo. The codebook case above remains a desk check.

<a id="consented-pilot-interview-handoff"></a>

## Consented pilot interview handoff

This fictional pilot asks when a printed pickup cue would help visitors collect a reserved kit at a library. The sampling screener looks for first-time pickup visitors in two contrasting conditions: arriving alone or with someone who knows the pickup procedure. It is a purposive contrast, not a representative sample. Passing the screener is not permission to use an interview.

The first draft asked whether the cue was useful. After a fictional desk rehearsal (not participant evidence), the team revised the prompt to ask what the visitor actually relied on. The two eligible interviews used the revised prompt. A third applicant passed screening, but there is no matching consent record: keep that case ineligible, with no transcript, quote, or interpretation in the handoff.

Walk each eligible interview from the screener and prior, scoped consent to the exact guide revision and transcript line. Then read the reflexive memo alongside the counterexample. The desk worker's expectations may have shaped the initial interpretation. One visitor used a cue; the other relied on a companion and did not use it. The memo narrows the interpretation, and the decision proposes only a follow-up test in the unaided condition. It does not establish effectiveness or authorize rollout.

Run the bundled synthetic replay from the repository root with Node.js 22 or later:

```sh
node skills/research-qualitative-analysis/scripts/check-consented-pilot-interview-handoff.mjs
```

The checker uses only the pinned fixture below and accepts no inputs. Its receipt checks the links, not the validity of the interpretation or any real consent. Do not use this exercise to process private transcripts or records.

### Synthetic pilot record

```json
{
  "caseId": "synthetic-library-kit-pickup",
  "revision": "pilot-handoff-v1",
  "screener": {
    "revision": "pickup-screener-v1",
    "eligibleStrata": ["unaided", "companion-guided"],
    "records": [
      { "id": "SCREEN-01", "case": "P01", "firstPickup": true, "stratum": "unaided" },
      { "id": "SCREEN-02", "case": "P02", "firstPickup": true, "stratum": "companion-guided" },
      { "id": "SCREEN-03", "case": "P03", "firstPickup": true, "stratum": "unaided" }
    ]
  },
  "guides": [
    { "revision": "pickup-guide-v1", "previous": null, "promptId": "Q1", "prompt": "Was the printed cue helpful?" },
    { "revision": "pickup-guide-v2", "previous": "pickup-guide-v1", "promptId": "Q1", "prompt": "What did you rely on to find the pickup shelf?", "reason": "Desk rehearsal showed the old wording assumed the visitor had used the printed cue." }
  ],
  "consents": [
    { "id": "CONSENT-01", "case": "P01", "guideRevision": "pickup-guide-v2", "status": "granted", "scope": ["pilot-interview", "quote-in-pilot-memo"], "step": 1 },
    { "id": "CONSENT-02", "case": "P02", "guideRevision": "pickup-guide-v2", "status": "granted", "scope": ["pilot-interview", "quote-in-pilot-memo"], "step": 1 }
  ],
  "interviews": [
    { "id": "INT-01", "case": "P01", "screenRef": "SCREEN-01", "consentRef": "CONSENT-01", "guideRevision": "pickup-guide-v2", "promptId": "Q1", "step": 2 },
    { "id": "INT-02", "case": "P02", "screenRef": "SCREEN-02", "consentRef": "CONSENT-02", "guideRevision": "pickup-guide-v2", "promptId": "Q1", "step": 2 },
    { "id": "INT-03", "case": "P03", "screenRef": "SCREEN-03", "consentRef": null, "guideRevision": "pickup-guide-v2", "promptId": "Q1", "step": 2 }
  ],
  "transcripts": [
    { "revision": "INT-01-transcript-v1", "interviewRef": "INT-01", "lines": ["Q1: What did you rely on to find the pickup shelf?", "I followed the arrow on the printed card to the shelf."] },
    { "revision": "INT-02-transcript-v1", "interviewRef": "INT-02", "lines": ["Q1: What did you rely on to find the pickup shelf?", "My companion showed me the shelf. I did not look at the card."] }
  ],
  "quotes": [
    { "id": "QUOTE-01", "transcriptRevision": "INT-01-transcript-v1", "line": 2, "text": "I followed the arrow on the printed card to the shelf." },
    { "id": "QUOTE-02", "transcriptRevision": "INT-02-transcript-v1", "line": 2, "text": "My companion showed me the shelf. I did not look at the card." }
  ],
  "memo": {
    "revision": "pickup-reflexive-memo-v1",
    "approach": "reflexive-thematic-analysis",
    "position": "As a desk worker who designed the cue, I initially expected printed directions to explain how visitors found the shelf.",
    "initialReading": "The printed cue guides first-time pickups.",
    "supportRef": "QUOTE-01",
    "negativeCase": {
      "id": "NEG-01",
      "quoteRef": "QUOTE-02",
      "implication": "A visitor with a knowledgeable companion found the shelf without using the cue; the cue was not necessary in that case."
    },
    "revisedReading": "The cue was one reported source of direction in the unaided case; companion guidance was an alternative in the contrasting case."
  },
  "decision": {
    "id": "DECISION-01",
    "memoRevision": "pickup-reflexive-memo-v1",
    "negativeCaseRef": "NEG-01",
    "status": "proposed-for-retest",
    "scope": "unaided first-time kit pickups at this library",
    "action": "Test the printed cue with a new set of unaided first-time visitors before deciding whether to change the pickup instructions.",
    "limitation": "Two purposively selected accounts do not establish a causal effect or justify rollout."
  }
}
```

<a id="corpus-lineage-sampling-and-card-sort"></a>

## Qualitative analysis replays

From the checkout root with Node.js 22 or later, run the bundled fictional cases:

```sh
node skills/research-qualitative-analysis/scripts/check-corpus-lineage-sampling-and-card-sort.mjs
```

The JSON receipt includes the source text, exact row IDs and fixture revisions. The command does not accept other inputs or contact a provider.

### Corpus and sampling

- **Token lineage.** `A`–`E` retain Spanish, French and English text, repeated terms and negation. The pinned rule applies NFC and default lowercase, then takes maximal runs of Unicode letters and marks. It neither removes stop words nor stems. `café` and `jardín` each occur four times, `not` twice and `no` once. The alternate rule retains ASCII hyphens between token parts: only `E` changes, each base term falls to three and `café-jardín` goes from zero to one.
- **Seed sensitivity.** The two-feature toy k-means uses raw `café` and `jardín` counts and two clusters. Seed indices `0` and `2` pick adjacent initial documents `A/C` and `D/B`; a distance tie goes to the first centroid. After aligning the otherwise arbitrary labels, only `E` switches (`1/5` documents; `4/10` unordered pairs change co-membership). This measures instability on these five documents, not topic quality or expected instability in another corpus.
- **Reference error.** Independently of the clustering, the rule `not` or `no` predicts `concern`; other rows predict `okay`. Join the supplied fictional reference judgments by ID, not row order. With rows reference and columns predicted, both ordered `concern`, `okay`, the table is `[[2,1],[1,1]]`. `D` is a missed concern and `C` a false concern. This is a fixture tally, not a validated multilingual sentiment method.
- **Theoretical sampling.** `S2` contradicts the emergent first-visit rule: the visitor saw directions early and did not get a map. `B1` predicts map-getting only for first-time visitors with late directions; `B2` predicts it for any visitor with late directions. The next proposed case keeps late directions as in `S1` but uses a repeat visitor; the two boundaries predict different outcomes. The contrast was not observed. Saturation remains unestablished until that check is observed and any new contradiction is reviewed; even then the result calls for judgment, not automatic closure.

### Grouping, card sorts and journey

- **Grouping audit.** The supplied mock decisions retain `hours discoverability` from `R1/R2` and `room identification` from `R3`. `Staff hostility` remains in the rejected list with `R2` and the reason for rejection. The invented uptake metric is rejected for lack of outcome measurements, and its name and value do not enter the receipt. No model, real reviewer or campaign was run.
- **Card sorts.** Count a pair only when both cards appear in a sort. With `A` omitted in `T4`, the together/eligible counts are `AB=0/3`, `AC=2/3`, and `BC=2/4`. `AB` is an observed zero, not an unknown pair. `C` sorts with anchor `A` in `T1/T2` and `B` in `T3/T4`. A separate test must ask new participants to match cards to proposed labels without showing the original groups; that test is pending.
- **Journey.** `J1` anchors the booking task, `J2` the lost confirmation and notebook workaround, and `J3` the lack of lasting proof. None verifies whether the booking went through. Room pickup has no evidence; wanting to reassure partners is an unconfirmed motive, not a finding. A retrievable confirmation is a proposal grounded in `J2/J3`, not a tested remedy.

Only the local Node replay is covered. Live sampling, reviewer judgment, label validation, remedy outcomes and replication in other runtimes were not observed. External providers and deployment are out of scope.

<a id="feedback-scope-and-followup-evidence"></a>

## Feedback scope and follow-up evidence

Use this synthetic exercise to decide what feedback supports and what would close a proposed fix. Keep sampled feedback, opaque summaries, and outcome measurements separate. None of the rows below are real reports or an estimate of user prevalence.

### Replay the eight cases

| Case | What to count | What to decide |
| --- | --- | --- |
| Onboarding | Count one outcome per first attempt in the eligible cohort. Keep retry and staff attempts out of both numerator and denominator. Baseline: 4 failures in 8 eligible attempts. | Test the instruction change alone on the same eligibility rule, cohort and observation window. With at least 8 eligible attempts per wave, require a failure rate of at most 25% and a drop of at least 25 percentage points. Missing, undersized or incomparable follow-up leaves the proposal pending verification. A comparable miss keeps it open for triage. |
| Rating oversample | Record both frame and observed counts: low 4/10, other 2/90. The issue spans 5 sampled low/other records (4 low, 1 other); the sixth is a severe issue outside that theme. | Report the sampling imbalance. Review the blocker first on severity and its evidence reference, not on popularity or an extrapolated rate. |
| Themes and sentiment | Count each record once by sentiment; count each theme assignment separately, retaining overlaps. The 12 records contain 15 theme assignments. | Keep the supporting and contrary record references for the setup finding together when deciding priority. Do not interpret negative sentiment as a theme. |
| Channel coverage | Preserve the separate intake bases: 20 minor comments from a bounded feed capture versus one severe observation in a targeted pilot. | Escalate the pilot finding to accessibility review with an eligible keyboard-only retest; volume is not a common coverage denominator and escalation is not closure. |
| Consent and repeat reports | Exclude the limited channel's content from synthesis. In the permitted channel, two submissions by the same known reporter are two records and one confirmed independent report. | Keep the proposed fix pending verification. Record excluded scope without copying excluded report text into the ledger. |
| Missing page | Log requested and captured pages per rating stratum, and name the missing page. Count only captured rows. | A partial capture, including a missing last page, is not an empty page or a basis for a full-sample conclusion. |
| Denominator-free summary | Record 15 positive mentions as a reported aggregate; raw records and their denominator are unavailable. | Do not treat the aggregate as audited raw counts, unique users or a prevalence rate. |
| Exposure and use | Record exposure units, audiences and permissions independently. Public listings and pilot invitations are not interchangeable denominators. | Link the recurring public setup problem to an eligible-attempt validation test. Keep internal-only pilot evidence out of the public handoff even when its theme matches. |

The follow-up rows used for boundary checks are counterfactual test inputs, not observed results. A missing comparable retest is an unmet condition, not a finding of no improvement. For consolidated triage accounting, use the skill's existing bundled feedback handoff and checker separately: records, coded mentions and confirmed distinct reporters are different totals, and an owned proposal with conflicting evidence is still not a verified fix.

### Synthetic inputs (revision 1)

Theme rows use `[record, sentiment, themes, setup stance]`. A null stance means the record does not speak to the setup finding. Channel rows use `[record, exposure, reporter, issue]`; the limited channel's extra field is an invented exclusion marker, not evidence. In the channel coverage case, `count` bounds each set of synthetic observations (one per sequence position). No inputs are fetched or discovered.

```feedback-scope-and-followup-v1
{
  "onboarding": {
    "plan": { "cohort": "new-workspace", "eligibility": "first-attempt", "windowMinutes": 20, "minEligible": 8, "maxFailurePercent": 25, "minDropPoints": 25, "change": "instructions-only" },
    "baseline": { "cohort": "new-workspace", "eligibility": "first-attempt", "windowMinutes": 20, "change": "none", "attempts": [["first-attempt", "fail"], ["retry", "pass"], ["first-attempt", "pass"], ["first-attempt", "fail"], ["first-attempt", "fail"], ["staff", "fail"], ["first-attempt", "pass"], ["first-attempt", "pass"], ["first-attempt", "fail"], ["first-attempt", "pass"]] },
    "observedFollowup": null,
    "counterfactuals": { "atThreshold": ["fail", "pass", "pass", "pass", "pass", "fail", "pass", "pass"], "aboveThreshold": ["fail", "pass", "fail", "pass", "pass", "fail", "pass", "pass"] }
  },
  "oversample": {
    "frame": { "low": 10, "other": 90 },
    "sample": [["r01", "low", "navigation", "minor"], ["r02", "low", "navigation", "minor"], ["r03", "low", "navigation", "minor"], ["r04", "low", "navigation", "minor"], ["r05", "other", "navigation", "minor"], ["r06", "other", "keyboard-trap", "severe"]]
  },
  "coding": [
    ["c01", "negative", ["setup", "labels"], "support"],
    ["c02", "negative", ["setup"], "support"],
    ["c03", "negative", ["setup", "navigation"], "support"],
    ["c04", "positive", ["setup"], "contrary"],
    ["c05", "negative", ["labels"], null],
    ["c06", "positive", ["navigation"], null],
    ["c07", "mixed", ["labels", "navigation"], null],
    ["c08", "positive", ["navigation"], null],
    ["c09", "negative", ["setup"], "support"],
    ["c10", "positive", ["labels"], null],
    ["c11", "mixed", ["labels"], null],
    ["c12", "positive", ["navigation"], null]
  ],
  "channelCoverage": [
    { "source": "feed", "basis": "bounded-comment-capture", "unit": "comment", "issue": "layout-nit", "severity": "minor", "count": 20 },
    { "source": "pilot", "basis": "targeted-keyboard-session", "unit": "observed-finding", "issue": "keyboard-trap", "severity": "severe", "count": 1, "owner": "accessibility-review", "nextCheck": "blockers over eligible keyboard-only attempts", "retest": null }
  ],
  "consent": {
    "use": { "help-desk": true, "limited-session": false },
    "rows": [["d01", "help-desk", "reporter-a", "setup"], ["d02", "help-desk", "reporter-a", "setup"], ["d03", "limited-session", "reporter-b", "setup", "excluded-synthetic-marker"]],
    "proposal": { "issue": "setup", "change": "clarify-setup-instructions", "retest": null }
  },
  "pages": [
    { "rating": "low", "requested": [1, 2], "captured": [[1, ["lp1", "lp2"]]] },
    { "rating": "other", "requested": [1, 2], "captured": [[1, ["op1"]], [2, ["op2"]]] }
  ],
  "summary": { "polarity": "positive", "unit": "mention", "reported": 15, "recordDenominator": null, "rawRecords": null },
  "exposure": {
    "scopes": [
      { "id": "listing", "audience": "public", "unit": "listing-views", "observed": 120, "permittedUse": ["internal", "public"] },
      { "id": "pilot", "audience": "restricted", "unit": "pilot-invitations", "observed": 5, "permittedUse": ["internal"] }
    ],
    "rows": [["e01", "listing", "u1", "setup"], ["e02", "listing", "u2", "setup"], ["e03", "pilot", "u3", "setup"]],
    "proposal": { "issue": "setup", "scope": "listing", "owner": "onboarding-review", "nextCheck": "compare failures per eligible first onboarding attempt", "retest": null }
  }
}
```

<a id="feedback-version-and-remedy"></a>

## Version-specific feedback and remedy

A fictional export tool can show the same user-visible symptom, “nothing downloaded,” for different reasons. Triage the symptom by observed version and cause hypothesis, not by wording alone. In this exercise, the v1 reports suggest a buried download control; the v2 trace suggests a writer timeout. Neither hypothesis is established as fact.

Run the bundled replay from the repository root with Node.js 22 or later:

```sh
node skills/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.mjs
```

The checker reads only the pinned synthetic fixture below. It excludes the denied row before coding or counting. Reports from the same confirmed reporter via two routes count twice as records but once as independent support; an unlinked report counts as a mention and not as confirmed support. A contrary report remains visible alongside the supporting reports, and one record can carry multiple codes. The sample has no population denominator.

The worklist escalates a single severe keyboard blocker for accessibility review without calling it recurring. Two independent supporters qualify the v1 download issue for a separate, owned proposal. That proposal moves only the download control and specifies a version-specific retest over comparable eligible attempts. There is no observed retest; both actions remain pending. The replay checks the handoff, not the proposed remedies.

```feedback-version-and-remedy-v1
{
  "revision": "synthetic-export-feedback/1",
  "records": [
    {"id":"r01","route":"support","allowed":true,"reporter":"u01","version":"v1","codes":[["download-missing","buried-control","support","minor","Export completed, but I missed the download control."]]},
    {"id":"r02","route":"survey","allowed":true,"reporter":"u01","version":"v1","codes":[["download-missing","buried-control","support","minor","I reported the same missed control in the survey."]]},
    {"id":"r03","route":"pilot","allowed":true,"reporter":"u02","version":"v1","codes":[["download-missing","buried-control","support","minor","The completed export control was below the fold."],["help-label","ambiguous-copy","support","minor","I could not tell what the help label meant."]]},
    {"id":"r04","route":"support","allowed":true,"reporter":null,"version":"v1","codes":[["download-missing","buried-control","support","minor","I found the download control only after scrolling."]]},
    {"id":"r05","route":"pilot","allowed":true,"reporter":"u03","version":"v1","codes":[["download-missing","buried-control","contrary","minor","I saw the download control immediately and saved the file."]]},
    {"id":"r06","route":"pilot","allowed":true,"reporter":"u04","version":"v2","codes":[["download-missing","writer-timeout","support","minor","The control was visible, but the toy event log shows a write timeout."]]},
    {"id":"r07","route":"pilot","allowed":true,"reporter":"u05","version":"v2","codes":[["keyboard-blocker","focus-trap","support","severe","Tab navigation could not leave the export options."]]},
    {"id":"r08","route":"support","allowed":false,"reporter":"u06","version":"v2","codes":[["download-missing","writer-timeout","support","minor","Denied synthetic marker."]]}
  ],
  "worklist": [
    {"key":["v2","keyboard-blocker","focus-trap"],"route":"severity-escalation","owner":"accessibility-review","proposal":"Remove the focus trap in export options.","retest":{"version":"v2","task":"Exit export options using only the keyboard","numerator":"attempts blocked by focus","denominator":"eligible keyboard-only export options attempts","expected":"no focus blockers in comparable eligible attempts","observed":null}},
    {"key":["v1","download-missing","buried-control"],"route":"recurring-remedy","owner":"export-maintenance","proposal":"Move only the v1 download control above the fold.","retest":{"version":"v1","task":"Find and save a completed export without help","numerator":"attempts missing the download control","denominator":"eligible first attempts after a completed v1 export","expected":"fewer misses per eligible attempt with the moved control than with the original v1 layout","observed":null}}
  ]
}
```

<a id="located-qualitative-evidence-and-coding-handoffs"></a>

## Evidence-linked qualitative handoffs

Use these handoffs after selecting a qualitative approach and fixing the input revision. They organize evidence and interpretation; they do not adjudicate meaning or establish sampling adequacy. The local replay accepts no live inputs. All sample records, corrections, channels, and reviewer roles in it are fictional.

### Pin the evidence

For each source, keep a stable ID, revision, and unchanged text. A present span has `id`, `revision`, `start`, and `end`: zero-based UTF-16 offsets, start inclusive and end exclusive, against that exact revision. Reject stale revisions and out-of-bounds spans; do not relocate them by searching an edited source. Keep excerpts out of the release when no permitted wording is supplied. An empty field is not a reason to reconstruct a quote.

### Select the handoff

| Handoff | Record | Hold open |
| --- | --- | --- |
| Participant archetype | Link each behavior and goal to interview spans; attach a negating excerpt separately. Mark a profile based on one interview provisional in this fixture. Leave absent demographics blank. | The two-interview fixture threshold is not validation or a prevalence estimate. |
| Archival OCR correction | Record the sampled page number, original transcription span, corrected editorial version and revised span. Count exact place-name tokens on the same sampled pages before and after the correction. | Leave the corpus estimate unset when no extrapolation basis exists. The sample is stipulated, not an OCR or reader observation. |
| Participant journey | Use a single current-state map for discovery, enrollment/intake, and follow-up. Cite reports by channel, including both sides of a cross-channel handoff. Retain contradictory accounts beside the friction; attach a responsible role and an explicit priority to each proposed change. | Leave stages without evidence blank, causes without support unconfirmed, and remedy results unset. Do not infer emotional scores. |
| Corpus classification | Count distinct included IDs once each and count the chosen labels separately. Keep unknown records and disputed records with alternatives visible; alternatives are not chosen labels. | A boundary dispute is not resolved by the tally. |
| Quote ledger | Keep the old quote ID bound to its original version. Add a new ID for the corrected span, mark the old ID superseded by it, and list newly added and superseded IDs separately. | Wordings not explicitly enabled in the supplied fictional fixture remain empty; a status or location is not authorization. |
| Fictional judgment extraction | Treat a repeated case marker as separate mention spans pointing to one reference. Attribute quotation spans to the explicitly named earlier opinion rather than the current judgment. Compare with separate held-out annotations. | The toy markup says nothing about unstructured legal text, legal interpretation, or real citations. |
| Bounded qualitative sampling | Preserve the two frozen query strings and revision, requested versus captured batches, and source span for each code. Keep the contested code uncertain. | Do not treat missing batches as empty or infer population sentiment. The receipt does not run the queries. |
| Coding handoff | Compare the prior assignments with the split codebook. Recode every affected unit by stable ID, retain the contrary interview, and mark the old findings map stale. | Do not infer saturation from recoding or agreement. |
| Behavioral coding worklist | Link suggested task codes to exact text ranges in the supplied fictional capture. Keep conflicting labels on the same range unresolved. | The worklist does not acquire a capture, confirm authorization, or infer actual behavior. |

### Local replay

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-qualitative-analysis/scripts/check-located-qualitative-evidence-and-coding-handoffs.test.mjs
```

The earlier bundle already covers the single-account lost confirmation, missing stage, and unverified remedy. Keep that replay rather than copying the single-account fixture. The shared journey replay here adds the missing enrollment/intake and follow-up distinction, channel evidence, dissent, ownership, and ordering of changes.

```sh
node --test test/research-qualitative-analysis/scripts/check-corpus-lineage-sampling-and-card-sort.test.mjs
```

<a id="qualitative-counts-and-inference-boundaries"></a>

## Qualitative evidence boundary checks

Run the shared fictional replay from the checkout root with Node.js 22 or later:

```sh
node --test test/research-qualitative-analysis/scripts/check-qualitative-counts-and-inference-boundaries.test.mjs
```

This fixture exercises record handling only. It is not evidence of actual human coding or adjudication, recorded speech, consent, a tool change, or an observed remedy outcome. Matrix confidence labels describe corroboration in this fixture, not agreement or statistical confidence.

- **Theme matrix:** Fix eligibility before counting. Preserve excerpt-to-cluster ancestry and independent coding records. Keep pending adjudication separate; do not count a disputed assignment unless resolved by the chosen method. Count distinct eligible participants by segment and stance. Put single-support themes outside group findings and keep inferred needs out of both observed stance counts. A participant may contribute to both stances if the excerpts warrant it; do not add the stance counts to estimate participant coverage.
- **Transcript:** Report complete timestamp and speaker-label coverage separately from their joint coverage. Compare valid intervals as half-open ranges. Withhold shares when any turn lacks either field, when intervals overlap (no allocation rule in this fixture), or when total usable duration is zero. A speaker change alone does not start a new topic or establish approval. Ground only the declared distinct work proposal in exact turns of the pinned revision.
- **Encoded letters:** Resolve counted mentions to literal half-open character spans of the pinned transcription. Keep uncertain readings visible in the inclusive tally and rerun the same directional count rule excluding them. The fixture compares mentions of two encoded entities, not original spellings or historical frequency.
- **Friction and opportunity:** Count a repetition code at most once per eligible interaction and release only the aggregate. A passage where the pattern could have appeared but did not is a negative case; a passage without a chance to observe it is not. Do not infer personal traits.
- **Interpretive provenance:** Missing exact memo provenance blocks drafting a claim. A traceable memo does not establish applicability elsewhere. On a reflexive theme split, retain the prior memo and contrary case and enumerate the affected claims and relationships. Do not gate reflexive interpretation on coder agreement.
- **Adoption:** Keep same-job incidents distinct when their switching triggers differ. A feature request or statement of willingness is not a switch; a single documented switch does not prove a general adoption criterion.
- **Feedback:** Reuse the distinct-reporter, conflict, severity and single-change design checks in `node --test test/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.test.mjs test/research-qualitative-analysis/feedback-scope-and-followup-evidence.test.mjs`. Route a restricted-content marker separately without carrying the content into usability triage. A missing or incomparable follow-up leaves a usability remedy pending; equal rates in a comparable **counterfactual** illustrate a reopen decision without claiming any observed fix or no-improvement result.

### Fictional records, revision 1

The matrix contains five modeled interviews; south has only one eligible interview. The two disputed labels illustrate the handoff shape, not a human decision. The fourth excerpt duplicates the same participant's words. Seconds in the transcript are invented. Letter offsets use JavaScript string indices; the input contains only ASCII.

```qualitative-boundaries-v1
{
  "participants": [
    {"id":"p1","segment":"north","eligible":true},{"id":"p2","segment":"north","eligible":true},
    {"id":"p3","segment":"south","eligible":true},{"id":"p4","segment":"south","eligible":false},{"id":"p5","segment":"south","eligible":false}
  ],
  "excerpts": [
    {"id":"e1","participant":"p1","text":"The room was hard to find.","cluster":"locations","stance":"support"},
    {"id":"e2","participant":"p1","text":"The door has no sign.","cluster":"locations","stance":"support"},
    {"id":"e3","participant":"p1","text":"I looked twice for the door.","cluster":"locations","stance":"support"},
    {"id":"e4","participant":"p1","text":"The room was hard to find.","cluster":"locations","stance":"support"},
    {"id":"e5","participant":"p2","text":"I had to ask which room.","cluster":"locations","stance":"support"},
    {"id":"e6","participant":"p3","text":"I found the room directly.","cluster":"locations","stance":"contrary"},
    {"id":"e7","participant":"p1","text":"The bell rang loudly when I entered.","cluster":"bell","stance":"support"},
    {"id":"e8","participant":"p4","text":"The room was hard to find.","cluster":"locations","stance":"support"}
  ],
  "clusters":{"locations":"find-room","bell":"entry-noise"},
  "coding":{"unit":"e2","ratings":[["coder-a","locations"],["coder-b","signage"]],"adjudication":null},
  "inferredNeeds":[{"theme":"find-room","hypothesis":"A printed map might help.","basis":["e1","e5"]}],
  "transcript":{"revision":"meeting/1","turns":[
    {"id":"t1","speaker":"a","start":0,"end":4,"topic":"supplies","text":"How many folders remain?"},
    {"id":"t2","speaker":"b","start":3,"end":6,"topic":"supplies","text":"We have a dozen folders."},
    {"id":"t3","speaker":null,"start":7,"end":null,"topic":"signage","text":"Could we draft a sign for the room?"},
    {"id":"t4","speaker":"a","start":8,"end":10,"topic":"signage","text":"A first draft could go on the notice board."}
  ],"proposal":{"revision":"meeting/1","topic":"signage","from":"t3","to":"t4"}},
  "letters":{"revision":"letters/1","texts":{"l1":"Fern and fern.","l2":"Reed, maybe reed."},"mentions":[
    {"letter":"l1","start":0,"end":4,"text":"Fern","entity":"fern","uncertain":false},
    {"letter":"l1","start":9,"end":13,"text":"fern","entity":"fern","uncertain":false},
    {"letter":"l2","start":0,"end":4,"text":"Reed","entity":"reed","uncertain":false},
    {"letter":"l2","start":12,"end":16,"text":"reed","entity":"reed","uncertain":true}
  ]},
  "interactions":[
    {"id":"i1","eligible":true,"events":["folder-request","folder-request","folder-request"]},
    {"id":"i2","eligible":true,"events":["folder-request","folder-request"]},
    {"id":"i3","eligible":true,"events":["folder-request","format-request"]},
    {"id":"i4","eligible":true,"events":["format-request"]},
    {"id":"i5","eligible":true,"events":[]}
  ],
  "opportunities":[{"id":"o1","opportunity":true,"observed":false},{"id":"o2","opportunity":false,"observed":null}],
  "interpretation":{
    "memos":[{"revision":"memo/1","scope":"reading-room","themes":["navigation"]},{"revision":"memo/2","scope":"reading-room","themes":["room-discovery","door-marking"]}],
    "claims":[{"id":"c1","memo":"memo/1","theme":"navigation"},{"id":"c2","memo":"memo/missing","theme":"navigation"},{"id":"c3","memo":"memo/1","theme":"other"}],
    "relationships":[{"id":"r1","ends":["navigation","arrival"]},{"id":"r2","ends":["noise","arrival"]}],
    "split":{"prior":"memo/1","next":"memo/2","old":"navigation","new":["room-discovery","door-marking"],"contrary":"e6"},
    "outsideScopeEvidence":null
  },
  "episodes":[
    {"id":"a1","kind":"incident","job":"reopen a catalog","trigger":"export could not be reproduced","alternative":"dated paper snapshot","switched":true},
    {"id":"a2","kind":"incident","job":"reopen a catalog","trigger":"second copy required duplicate entry","alternative":"shared index cards","switched":false},
    {"id":"a3","kind":"request","job":"reopen a catalog","feature":"one-button copy","willingness":"hypothetical"}
  ],
  "feedback":{"routes":[{"kind":"restricted-scope"},{"kind":"usability"}],"causeHypothesis":"missing setup label","change":"label-only",
    "baseline":{"version":"v1","basis":"first setup attempts","eligible":8,"failures":4},
    "observedFollowup":null,"counterfactual":{"version":"v2","basis":"first setup attempts","change":"label-only","eligible":10,"failures":5}}
}
```

<a id="qualitative-replay-and-rival-readings"></a>

## Qualitative evidence replays

Run `node --test test/research-qualitative-analysis/scripts/check-qualitative-replay-and-rival-readings.test.mjs` from the checkout root. The checker reads only the embedded fictional corpus. It does not recruit readers, collect exports, fit topics, establish permission, or produce scientific evidence.

- **Switching:** Start with the goal, tool and incident, not the requested feature. Tie abandonment triggers to reported use followed by stopping. Keep non-adoption and feature suggestions separate, as in the [adoption boundary](#qualitative-counts-and-inference-boundaries); the adoption criterion is untested without a supporting incident. Replacing the toy episode with real evidence is outside this replay.
- **Text transforms:** Record the raw revision, language tag and transform version. Declare the lexical distinctions before comparing transform outputs. A collision within a language is a loss even if the resulting token remains searchable.
- **Interview:** Match the prompt and quotation to the exact permitted transcript line. Keep unanswered prompts null. Label the barrier and workaround as statements from that line; give an inferred goal its own status and a question that could disconfirm it.
- **Sampling:** Count canonical thread IDs, not captures or likes. Keep saved coverage windows, aliases, eligible denominators and the cap visible. A failed query, disabled comments and inaccessible replies do not supply evidence of neutral sentiment. `null` metrics are withheld or unavailable, not measured zeroes.
- **Text-analysis routes:** For discovery, compare declared topic IDs using an explicit crosswalk and preserve representative locators. Compare seed and topic-count variants separately; if a topic is absent its association is not estimable in that run. Measurement uses paired reference codes, and held-out prediction requires separate predictions, labels and a metric. These supplied assignments and reference labels are fictional; neither human agreement nor predictive performance was measured.
- **Framing and recoding:** Link repeated wording, sparse concerns and the alternative reading to exact passages. Frequency is not a measure of importance. Before promoting a split, pin an actual owner decision to the new codebook version; stage all units coded with the split label for recoding, including contrary evidence. Flag the old map stale for the proposed version; do not label the new map current before review and recoding.
- **Set comparison:** Keep anchors and tie handling explicit. Compare the same conjunction and outcome under both thresholds. Keep contradictory configurations rather than assigning a majority outcome; the table lists observed configurations only and no result relies on a logical remainder.
- **Feedback triage:** Reuse `node --test test/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.test.mjs` for channel identity, version separation, conflicting evidence and a version-specific proposed check. It does not establish prevalence or verify a remedy.

```qualitative-replay-v1
{
  "revision": "fictional-qualitative/1",
  "switching": {
    "goal": "Keep track of lending notes", "proposedCriterion": "Offline editing would motivate adoption",
    "records": [
      {"id":"switch:1","kind":"episode","used":true,"stopped":true,"trigger":"duplicate notes after sync","text":"I used the index for lending notes, then quit when sync made duplicates."},
      {"id":"switch:2","kind":"episode","used":true,"stopped":true,"trigger":"no keyboard export","text":"I used the index for lending notes, then quit when keyboard export was unavailable."},
      {"id":"switch:3","kind":"request","text":"Could the index support offline editing?"},
      {"id":"switch:4","kind":"episode","used":false,"stopped":false,"text":"I considered the index but stayed with my notebook."}
    ]
  },
  "normalization": {
    "languageTagsVersion":"declared-language/1",
    "rows":[["tokens:1","es","sí"],["tokens:2","es","si"],["tokens:3","fr","où"],["tokens:4","fr","ou"]],
    "contrasts":[["tokens:1","tokens:2","affirmation versus condition"],["tokens:3","tokens:4","place versus disjunction"]]
  },
  "interview": {
    "lines":[["interview:2","Q1",true,"The menu was out of reach, so I wrote the code on paper."],["interview:4","Q3",false,"I found another way."]],
    "prompts":[["Q1","What got in the way and what did you do?"],["Q2","Would you use the index again?"]],
    "answers":[["Q1","interview:2","The menu was out of reach, so I wrote the code on paper."],["Q1","interview:2","I always preferred paper."],["Q3","interview:4","I found another way."],["Q2","interview:2","The menu was out of reach, so I wrote the code on paper."]],
    "brief":{"barrier":"The menu was out of reach","workaround":"I wrote the code on paper","inferredGoal":"Keep the code available later","followUp":"What did you expect to do with the paper code?"}
  },
  "social": {
    "cap":4,
    "queries":[["forum","lending index","2030-01-01","2030-01-07","saved",3],["video","loan tracker","2030-01-04","2030-01-09","saved",3],["video","index notes","2030-01-01","2030-01-03","failed",null]],
    "captures":[
      {"id":"capture:1","query":0,"date":"2030-01-04","parent":"forum:a","thread":"origin:a","likes":300,"replies":"inaccessible","comment":"The index needed a keyboard route."},
      {"id":"capture:2","query":1,"date":"2030-01-05","parent":"video:b","thread":"origin:a","likes":null,"replies":"saved","comment":"The index needed a keyboard route."},
      {"id":"capture:3","query":1,"date":"2030-01-06","parent":"video:c","thread":"origin:a","likes":0,"replies":"saved","comment":"The index needed a keyboard route."},
      {"id":"capture:4","query":0,"date":"2030-01-06","parent":"forum:d","thread":"origin:d","likes":1,"replies":"saved","comment":"The index made finding a kit easier."}
    ],
    "unavailable":[{"query":1,"parent":"video:e","reason":"comments unavailable"}]
  },
  "textRoutes": {
    "corpus":[["survey:1","desk","The shelf label was easy to read."],["survey:2","desk","The shelf label helped."],["survey:3","desk","Keyboard navigation stopped."],["survey:4","remote","I could read the shelf label."],["survey:5","remote","The code was convenient."],["survey:6","remote","I used a paper note."]],
    "runs":[
      {"seed":3,"k":2,"topics":[["a","labels",["survey:1","survey:2","survey:4"]],["b","access",["survey:3"]]]},
      {"seed":8,"k":2,"topics":[["d","labels",["survey:1","survey:2","survey:4"]],["c","workarounds",["survey:3","survey:6"]]]},
      {"seed":3,"k":3,"topics":[["g","labels",["survey:1","survey:2","survey:4"]],["h","workarounds",["survey:6"]],["i","convenience",["survey:5"]]]}
    ],
    "measurement":[["measure:1","access","access"],["measure:2","access","other"],["measure:3","other","access"],["measure:4","other","access"]],
    "heldOut":[["held-out:1","access"],["held-out:2","other"]]
  },
  "framing": {
    "passages":[["memo:1","efficiency","Save time at the lending desk."],["memo:2","efficiency","Fewer steps per kit."],["memo:3","efficiency","Cut pickup time."],["memo:4","access","The shortcut leaves the menu out of reach."]],
    "decision":"Describe efficiency as recurring language, not the most consequential concern.",
    "rival":"Fewer steps may be an access benefit for some routes even if the shortcut excludes others."
  },
  "coding": {
    "old":"codes/1","proposed":"codes/2","ownerReview":null,"split":["access",["navigation","reach"]],
    "units":[["coding:1","access",false,"I could not leave the menu."],["coding:2","access",true,"The menu was easy to reach."],["coding:3","efficiency",false,"Pickup took one step."]],
    "mapVersion":"codes/1"
  },
  "qca": {
    "cases":[["set:1",8,8,1],["set:2",7,7,0],["set:3",5,8,1],["set:4",9,3,1],["set:5",2,2,0]],
    "primary":[6,6],"sensitivity":[5,6]
  }
}
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Qualitative analysis replays](#corpus-lineage-sampling-and-card-sort)
- [Evidence-linked qualitative handoffs](#located-qualitative-evidence-and-coding-handoffs)
- [Qualitative evidence boundary checks](#qualitative-counts-and-inference-boundaries)
- [Qualitative evidence replays](#qualitative-replay-and-rival-readings)
