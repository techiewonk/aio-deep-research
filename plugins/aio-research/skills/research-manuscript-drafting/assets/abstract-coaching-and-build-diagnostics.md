# Abstract coaching and exact-candidate build checks

## Learn the structure, not the claims

Confirm that each exemplar is authorized for coaching and record its permitted use against the exact text. Label the rhetorical moves in each abstract before comparing them. Keep exemplar IDs out of the project citation trail. Draft with project evidence only, and record an edit by revision, sentence, exact before/after text and evidence ID. Log rejected transfers separately so reviewers can see what was considered and why it was excluded.

### Worked exercise: a fictional library check

Both exemplars below were written for this exercise and authorized for **structural guidance only**. All results are fictional. The shared pattern is **question → bounded observation → limitation**; the transfer is the order of those moves, not the measurements, certainty or wording. Draft for library volunteers who need to know whether the result extends beyond the observed shelf.

```json
{
  "exemplars": [
    {
      "id": "EX-1",
      "use": "structural-guidance-only",
      "sentences": [
        { "move": "question", "text": "We asked whether colored tags made sorting easier." },
        { "move": "bounded-observation", "text": "Sorting time fell by 40% in one trial." },
        { "move": "limitation", "text": "We did not test other tag designs." }
      ]
    },
    {
      "id": "EX-2",
      "use": "structural-guidance-only",
      "sentences": [
        { "move": "question", "text": "We asked whether larger icons helped readers find map keys." },
        { "move": "bounded-observation", "text": "Nine of twelve readers located the key on the first try." },
        { "move": "limitation", "text": "The exercise used only one printed map." }
      ]
    }
  ],
  "projectEvidence": [
    { "id": "P-1", "locator": "practice-check sheet, rows 1–10", "text": "On one practice shelf, volunteers matched eight of ten books to the correct labels." },
    { "id": "P-2", "locator": "practice-check sheet, scope note", "text": "No other shelves were checked." }
  ],
  "seed": [
    "We checked whether shelf labels helped volunteers put books in the right place.",
    "The labels improved sorting.",
    "No other shelves were checked."
  ],
  "draft": [
    "We checked whether shelf labels helped volunteers put books in the right place.",
    "On one practice shelf, volunteers matched eight of ten books to the correct labels.",
    "No other shelves were checked."
  ],
  "citationTrail": [
    { "sentence": 2, "id": "P-1" },
    { "sentence": 3, "id": "P-2" }
  ],
  "edit": {
    "location": "r1 skeleton → r2 abstract, sentence 2",
    "sentence": 2,
    "before": "The labels improved sorting.",
    "after": "On one practice shelf, volunteers matched eight of ten books to the correct labels.",
    "evidence": "P-1",
    "reason": "The sheet has no comparison group or baseline, so it supports a match count, not improvement."
  },
  "rejectedTransfer": {
    "exemplar": "EX-1",
    "sentence": 2,
    "text": "Sorting time fell by 40% in one trial.",
    "decision": "reject-from-draft-and-citation-trail",
    "reason": "The held practice sheet contains no timing data."
  },
  "selfCritique": "The seed overstated what the count showed. The revision tells volunteers what happened in plain language (eight of ten on one shelf) and says what was not checked. It cannot establish that labels caused the matches or that the result will hold on another shelf."
}
```

## Keep build diagnostics separate from rendered review

Use the exact approved class and freeze the source, bibliography and figure inputs for each build. Keep the raw compiler log and hash it alongside the PDF, manifest and venue limit. For a successful build with an overfull table or font substitution, record the raw log line and message against that PDF digest. Do not mark those warnings resolved just because the compiler returned zero. Record rendered review separately: `not-performed` until someone reviews the actual pages of that PDF. A warning excerpt is not a visual diagnosis of clipping or glyph legibility.

Use a page counter on the candidate itself, and bind the observed count and supplied cap to its digest. Changing the figure invalidates the prior receipt even before the rebuild. Build again, remeasure, and retain the old receipt as history only. A new candidate above the cap is blocked; a passing count alone does not imply readiness.

The offline exercise uses a synthetic local class over `article`. One candidate produces both warnings; a separate clean pair changes only a figure's height while holding the one-page limit fixed. Runtime records include exact PDF and raw-log digests, line-located warnings and measured counts. An opt-in run requires trusted preinstalled `AIO_TEST_PDFLATEX` and `AIO_TEST_PDFINFO` paths and a disposable `AIO_TEST_PDF_SCRATCH` directory; no install or browser is needed. Set `AIO_FRAGMENT_KEEP_BUILDS=1` to keep the raw logs, candidates and receipts in that scratch directory for inspection; otherwise the test removes them. These are fixture observations, not venue approval or rendered QA.
