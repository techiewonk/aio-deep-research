# Desk organizer limitation trace

This invented disclosure consists of two complete figure legends. The legends are text stand-ins for numbered drawing callouts; there are no drawing images or other disclosure pages. The review list is separate from the disclosure. A phrase in that list is not evidence that the organizer includes it.

## Pinned fixture

The SHA-256 is `a51ab8bc67a7b3bc89d259277a9ddd5827eba272106481bb758059736b761c8c`. Hash only the bytes between the fence lines (UTF-8, LF, including the final newline before the closing fence).

```json
{
  "schemaVersion": 1,
  "disclosureId": "toy-desk-organizer-v1",
  "embodiments": [
    {
      "id": "shallow-tray",
      "figure": "FIG. 1",
      "callouts": [
        {
          "numeral": 10,
          "feature": "tray base"
        },
        {
          "numeral": 18,
          "feature": "pencil ledge"
        }
      ]
    },
    {
      "id": "upright-tray",
      "figure": "FIG. 2",
      "callouts": [
        {
          "numeral": 10,
          "feature": "tray base"
        },
        {
          "numeral": 18,
          "feature": "note stop"
        }
      ]
    }
  ],
  "review": [
    "tray base",
    "pencil ledge",
    "note stop",
    "fold-down handle"
  ]
}
```

Save those exact bytes as `organizer.json`. From the skill directory, in a shell with stdin redirection, run `node scripts/check-organizer-limitation-trace.mjs FIXTURE_SHA256 < organizer.json`, substituting the pin above. The check compares labels literally and reports JSON Pointers into the pinned record. It does not interpret artwork or equate similar terms.

## Expected trace

- Numeral **10** is `tray base` in both figures: `/embodiments/0/callouts/0` and `/embodiments/1/callouts/0`.
- Numeral **18** is `pencil ledge` at `/embodiments/0/callouts/1` (shallow-tray, FIG. 1) and `note stop` at `/embodiments/1/callouts/1` (upright-tray, FIG. 2). Both mentions stay as written. The numeral conflict is **unresolved**; neither label is selected as correct.
- `fold-down handle` is requested at `/review/3`. Neither of the legend ranges `/embodiments/0/callouts` and `/embodiments/1/callouts` contains that label. The feature is **unresolved** with no disclosure locator. Do not infer it from the tray or add it to either legend.

The owner decides whether either item needs correction or more evidence. The trace makes no assertion beyond the pinned fixture and provides no legal assessment.
