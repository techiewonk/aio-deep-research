# Local PDF relocation dry run

Use the audit to propose a new path for a PDF whose SHA-256 was recorded before its move. It reads live bytes from explicitly listed local candidates; it does not rename, copy, restore, or update anything. A proposal is not an applied relink.

## Run the synthetic acceptance case

From the source checkout root, with Node.js 22 or later and an existing absolute disposable scratch directory, run in PowerShell:

```powershell
$env:AIO_NATIVE_PDF_RELINK = '1'
$env:AIO_NATIVE_PDF_RELINK_SCRATCH = '<absolute path to existing disposable scratch directory>'
node --test test/research-paper-retrieval/scripts/check-native-observed-pdf-relink.test.mjs
```

The test is checkout-only. No PDF executable, library manager, or plugin is needed. It generates valid first-party PDFs with one physical page and an embedded note, uses a fresh child directory, and removes only that directory after the test.

## Audit inputs and result

The checkout module `skills/research-paper-retrieval/scripts/check-native-observed-pdf-relink.mjs` exports `auditPdfRelink({ root, original, candidates, annotationLinks })`. Pass an absolute trusted local directory and keep it unchanged during the call. Supply `original` as `{ path, sha256 }` using the pre-move digest, up to 16 candidate paths, and up to 32 annotation records of the form `{ id, path, page }`. An annotation record refers to the original path and uses a positive physical page number. Paths use `/` separators relative to the root; directory and file stems use only ASCII letters, digits, hyphen and underscore, and file names end in `.pdf`. An invalid, unreadable, or oversized listed candidate (over 1 MiB) fails the audit rather than yielding a proposal from a partial inventory.

The receipt reports the observed digest of each candidate and groups case-insensitive basename collisions across the supplied inventory. It proposes a move only when exactly one digest matches and that candidate's basename is unambiguous. A collision among nonmatching candidates is still reported but does not prevent a proposal to an unrelated, unambiguous name. If the exact match is already at the recorded path, there is no move to propose.

Both frozen criteria (`85296a8e132a`, `a09c578517cf`) use one case: physically rename the original fixture, put different PDF bytes at the old path, and add another PDF with the same old basename. Expect only the relocated byte match to be proposed, both conflicting old basenames to be reported together, and the missing page-two annotation link to remain open. Withhold a proposal when the match is absent, duplicated, or has a conflicting target basename. Compare the file roster, byte digests, and file metadata before and after each dry run.

A PDF header and a matching digest are not a PDF parse or annotation-anchor verification. The audit leaves external annotation links open and does not observe manual or assistive-technology behavior, real library data, or usage rights.
