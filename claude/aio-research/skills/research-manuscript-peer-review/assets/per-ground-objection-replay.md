# Per-ground objection replay

A reply to one objection does not answer another. Keep every ground in the order it was raised. Mark a ground `supported` only when a reply names its ID and the supplied evidence contains the exact quoted line. Mark an unpaired ground `unanswered`, with no response or inferred evidence. If any ground is unanswered, emit `conditional` with each unanswered ground's original closure check, unchanged and in ground order.

This is an offline record check, not a judgment that the evidence settles the objection. A reviewer still needs to decide whether the reply and its evidence satisfy that ground's closure check. `supported` describes the recorded pairing, not manuscript approval.

## Replay a synthetic example

Save the single JSON line below as a UTF-8 file without a BOM. From the repository root, run `node skills/research-manuscript-peer-review/scripts/check-per-ground-objection-replay.mjs`, passing the saved file on standard input. The checker writes a versioned receipt to standard output. The outer input hash includes its line ending; the document pins do not depend on the envelope's formatting.

```json
{"kind":"per-ground-objection-replay","schemaVersion":1,"arguments":{"sha256":"e1c54cd50f77cbe7af5c345d1423d0be857f0dcb4b9283753888a310d025d6a8","text":"[{\"id\":\"counter-reset\",\"argument\":\"The toy counter may carry its prior value into the next round.\",\"closureCheck\":\"Show a zero reading before the next round.\"},{\"id\":\"trial-tally\",\"argument\":\"The toy table may count the last token twice.\",\"closureCheck\":\"Reconcile the table tally against the token ledger.\"}]\n"},"response":{"sha256":"5daa48e99395d6485d171f1c3110aad6158c7ef109775502d2d64142f366e507","text":"[{\"groundId\":\"counter-reset\",\"reply\":\"The log records zero before the next round.\",\"line\":1,\"quote\":\"Round 2 start: counter = 0.\"}]\n"},"evidence":{"sha256":"bbec03c154f78d2a9a3c5cdef60c2f9e614186210a57e5c014667577d272058d","text":"Round 2 start: counter = 0.\nTally entry awaits reconciliation.\n"}}
```

The receipt retains `counter-reset` as `supported`, with a pointer to its reply and line 1 of the pinned evidence, and `trial-tally` as `unanswered`, with `response: null`. Its exact disposition is:

```json
{
  "status": "conditional",
  "conditions": [
    {
      "groundId": "trial-tally",
      "closureCheck": "Reconcile the table tally against the token ledger."
    }
  ]
}
```

The checker accepts at most 64 KiB on standard input, with 1–16 grounds and at most one reply per ground. Each pin is the SHA-256 of the UTF-8 document text, including whitespace. Argument and reply pointers are zero-based JSON Pointers into their respective arrays; evidence refers to a one-based line delimited by LF and does not trim the quote. Wrong pins, unknown ground IDs, duplicate grounds or replies, and mismatched quotes fail with exit code 1 and no receipt. A valid conditional receipt exits 0: successful replay is not closure.
