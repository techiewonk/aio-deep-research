# Preview duplicate collection memberships

Compare two separately held, normalized exports from the same library. The check proposes a single work with the union of both records' collection links, but never chooses a surviving item or changes either original. It does not read native export formats, contact a provider, follow collection links, or open attachments.

## Run the synthetic example

From the skill directory, save the following as `left.json` and `right.json` in a local scratch directory or the working directory. Each block is one UTF-8 line followed by a single LF, with no BOM. The identifiers are fabricated.

`left.json`:

```json
{"schemaVersion":1,"libraryKey":"synthetic-library","itemKey":"item-a","identity":{"doi":"10.0000/example-work","version":{"kind":"version-of-record","revision":1}},"citationKey":"example2025","exportOutcome":{"status":"exported","citationKey":"exampleOld"},"collectionKeys":["methods"],"attachments":[{"attachmentKey":"pdf-a","status":"listed"}]}
```

`right.json`:

```json
{"schemaVersion":1,"libraryKey":"synthetic-library","itemKey":"item-b","identity":{"doi":"10.0000/example-work","version":{"kind":"version-of-record","revision":1}},"citationKey":"example2025","exportOutcome":{"status":"failed"},"collectionKeys":["reading"],"attachments":[{"attachmentKey":"pdf-b","status":"missing"}]}
```

```sh
node scripts/check-duplicate-membership-preview.mjs left.json 27021874f71afd1e5e95e2c6ab2b4cc600517cddc617fa4246f22ccf40bc6161 right.json 787988e4524e2cc738f18ef4267388376f4f8c6ab4588f6082944135696f8db8
```

Expect `proposal-only`, one `proposedWork`, and two links: `methods` from `item-a` and `reading` from `item-b`. The receipt separately flags a stale key for `item-a`, the reported missing attachment `pdf-b`, and `item-b`'s failed export. A `listed` attachment is only an entry in the supplied record, not evidence that a file exists. The recorded failure does not remove the known collection link or establish that the export succeeded.

## Review the receipt

- Supply an independent lowercase SHA-256 pin for each exact reviewed file. Changes to whitespace, line endings, or encoding invalidate the pin. Use trusted local regular files (not remote or network-mounted paths), at most 32 KiB each. JSON must use strict UTF-8 without BOM and have no duplicate members or extra fields. Collection and attachment lists each accept at most 64 unique keys; keys are case-sensitive opaque tokens of at most 96 ASCII letters, digits, dots, underscores, or hyphens, starting with a letter or digit.
- A proposal requires distinct item keys in the same library, the same canonical bare lowercase DOI (restricted ASCII subset), and an exact version kind and positive safe integer revision written without a decimal point or exponent. Allowed kinds are `preprint`, `accepted-manuscript`, `version-of-record`, and `correction`. Use `null` for an undeclared DOI or version; do not guess one. A disagreement or missing identity returns `identity-unresolved`, keeps both input memberships visible, and produces no proposal. No fuzzy or title-only matching is attempted.
- `citationKey` is the expected key from the held record. `exportOutcome` records either `exported` with the observed `citationKey` or `failed` with no key. Attachment entries use `listed` or `missing` and contain no paths. The receipt pins each input and retains the source item keys for shared and unique links.
- Exit 0 means a receipt was generated, not that the findings were resolved or a merge is ready. Invalid input exits 1 with a diagnostic and no receipt. Resolve discrepancies with the owner of the source records before taking any separately authorized action. This preview validates neither live membership nor attachment contents and has no apply step.

From a source checkout root, run `node --test test/research-bibliography-management/scripts/check-duplicate-membership-preview.test.mjs` to replay the example, check the input bytes before and after the preview, and exercise conflict and rejection cases.
