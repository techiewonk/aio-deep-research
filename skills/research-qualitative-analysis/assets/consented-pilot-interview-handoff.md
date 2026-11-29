# Consented pilot interview handoff

This fictional pilot asks when a printed pickup cue would help visitors collect a reserved kit at a library. The sampling screener looks for first-time pickup visitors in two contrasting conditions: arriving alone or with someone who knows the pickup procedure. It is a purposive contrast, not a representative sample. Passing the screener is not permission to use an interview.

The first draft asked whether the cue was useful. After a fictional desk rehearsal (not participant evidence), the team revised the prompt to ask what the visitor actually relied on. The two eligible interviews used the revised prompt. A third applicant passed screening, but there is no matching consent record: keep that case ineligible, with no transcript, quote, or interpretation in the handoff.

Walk each eligible interview from the screener and prior, scoped consent to the exact guide revision and transcript line. Then read the reflexive memo alongside the counterexample. The desk worker's expectations may have shaped the initial interpretation. One visitor used a cue; the other relied on a companion and did not use it. The memo narrows the interpretation, and the decision proposes only a follow-up test in the unaided condition. It does not establish effectiveness or authorize rollout.

Run the bundled synthetic replay from the repository root with Node.js 22 or later:

```sh
node skills/research-qualitative-analysis/scripts/check-consented-pilot-interview-handoff.mjs
```

The checker uses only the pinned fixture below and accepts no inputs. Its receipt checks the links, not the validity of the interpretation or any real consent. Do not use this exercise to process private transcripts or records.

## Synthetic pilot record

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
