# Held governance evidence

Use these two offline exercises to check what a synthetic governance record supports. Use only invented policy text, identifiers, and grants. The [local checker](../scripts/check-held-governance-evidence.mjs) does not verify authority, certify compliance, contact a storage service, or change access.

## Trace a changed reporting deadline

Pass two fictional `{ revision, text }` records and one control to `reviewReportingDeadline(prior, revised, control)`:

```js
const prior = { revision: 'syn-r1', text: 'Synthetic policy\nSubmit the incident report within 30 days.\n' };
const revised = { revision: 'syn-r2', text: 'Synthetic policy\nSubmit the incident report within 7 days.\n' };
const control = { id: 'syn-control', mappedTo: { revision: 'syn-r1', start: 17, end: 59 } };
```

Each revision must use the single clause shown, with a deadline of 1–999 days and matching final newline conventions. The two revision IDs must differ and the mapping must point to the entire old clause, not just the deadline. Span offsets are zero-based UTF-16 code units, with an exclusive end. In this example the checker marks `syn-control` stale at `syn-r1` `[17, 59)` and attaches one open review action to `syn-r2` `[17, 58)`. It quotes both clauses and leaves `complianceCertified` false. An open action is not a remapped control.

## Distinguish a public grant from missing inheritance evidence

Use the compact UTF-8 JSON line below plus exactly one LF (exclude the fences) as the `Buffer` passed to `reviewAccessBoundary(bytes, fixtureApproval)`:

```json
{"version":1,"exportId":"syn-export","datasetId":"syn-set","classification":"restricted","grants":[{"grantId":"syn-public-storage","kind":"direct","principal":"public"},{"grantId":"syn-inherited-storage","kind":"inherited","parentId":"syn-parent"}]}
```

Use the independently declared approval for this fictional fixture. Do not compute a replacement pin from candidate bytes that failed verification.

```js
const fixtureApproval = {
  exportId: 'syn-export',
  sha256: 'ddc5a1e9dca126293ef738bf12ab03ee1b5cb2725533128af405062854236310',
};
```

The v1 format accepts up to 8 KiB and 1–16 grants with distinct synthetic grant IDs. It represents only explicit public grants and inherited grants whose parent policies are not exported. It rejects unexpected fields, duplicate keys, and mismatched pins. The pin binds exact fixture bytes, not source authenticity or real authorization.

The receipt marks `syn-public-storage` **exposed** because the supplied row explicitly grants public access. It marks `syn-inherited-storage` **unknown** because the referenced parent policy was not exported. Unknown is not evidence of either public or private access. Neither finding describes live state. Do not supply credentials or make a remote request to resolve the exercise.

## Verify locally

From the repository root, run `node --test test/research-ethics-and-data-governance/scripts/check-held-governance-evidence.test.mjs`. Invalid inputs throw without producing a receipt.
