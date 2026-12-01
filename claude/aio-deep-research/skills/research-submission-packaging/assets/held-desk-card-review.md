# Held desk-card submission review

Replay original fictional records for *Desk-card inventory*, a note for the fictional Staple & Tray Bulletin. Start with the held edit, then reuse this candidate context for the policy, reproduction and highlights checks. Run `node --test test/research-submission-packaging/scripts/check-held-desk-card-review.test.mjs` from the source checkout. The checker works in memory on these synthetic records and never writes, replaces, uploads or submits a document. No result attests to human approval, a real venue policy, native rendering, delivery or release readiness.

```json
{
  "title": "Desk-card inventory",
  "venue": "Staple & Tray Bulletin",
  "document": {
    "anchor": "The cards were sorted by tray.",
    "addition": "This note counts only the sample cards.",
    "revision": "desk-1",
    "citations": ["CITATION TrayA", "CITATION TrayB"],
    "comment": "Clarify the sample boundary.",
    "deletion": "all cards"
  },
  "inventory": ["red", "red", "blue"],
  "highlightRule": {"count":3,"maxCharacters":40},
  "result": {"id":"tray-count","text":"Two of three sample cards are red.","locator":"Table 1"},
  "policies": [
    {"venue":"Staple & Tray Bulletin","role":"author","revision":"A2","checkedOn":"2026-10-01","use":"copyedit provided prose","permission":"confirmed-allowed","location":"AI-use note"},
    {"venue":"Staple & Tray Bulletin","role":"reviewer","revision":"R3","checkedOn":"2026-10-02","use":"summarize confidential review material","permission":"unconfirmed"}
  ],
  "uses": [
    {"role":"author","use":"copyedit provided prose","confidential":false},
    {"role":"reviewer","use":"summarize confidential review material","confidential":true,"material":"FICTIONAL PRIVATE REVIEW TOKEN"}
  ]
}
```

## Review boundaries

- **Held edit:** inspect exact unpacked WordprocessingML fixture parts. Check field codes and links, comment anchors and relationship, tracked deletion and paragraph style against the pre-edit record. Only the authorized prose delta may differ. A damaged trial yields a replacement map scoped to the exact original bytes and anchor; preserve those bytes as authority. A clean trial is not a file replacement decision.
- **Policy:** carry explicit venue, role, revision and date into the packaging handoff. Prepare only the allowed author disclosure. Missing or unconfirmed reviewer permission withholds the confidential material; never put its text in output.
- **Letter:** bind the draft to a seed identifying manuscript bytes, reproduction receipt bytes and the current locally reproduced result. Withhold on mismatch. Retain a stale draft only as history; no audit statement carries forward, and the missing declaration stays pending.
- **Highlights:** count three proposed rows and measure Unicode code points against the fictional venue cap. Compare each claim verbatim to the revision-bound, checked fixture result; do not treat a valid locator alone as support for novelty. Report length and evidence problems separately.
- **Structural conversion:** the optional Node test uses a locally installed Pandoc to convert the fixture below to DOCX in memory. Check the actual WordprocessingML for the heading style, list levels and table cells, and replay once with the heading deliberately flattened. The test records the converter version, embedded reference DOCX identity, and source and output digests. To run it, set `AIO_BUNDLE_0E3D_PANDOC` to a local absolute Pandoc executable path before running the source-checkout command above. A skip is not a native structure observation; this test does not render pages.

```conversion-source
# Desk-card inventory

- Sample trays
  - Red sample cards

| Tray label | Sample cards |
|------------|--------------|
| Red        | 2            |
| Blue       | 1            |
```

