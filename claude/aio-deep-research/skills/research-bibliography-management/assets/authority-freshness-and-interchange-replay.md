# Replay held bibliography decisions

These local checks use fictional inputs. They do not verify a real identity, resolve an affiliation, sync a collection, or perform a new review. An evidence locator or decision is a supplied observation, not proof that the underlying source was authenticated. Keep the inputs and the byte pins alongside any receipts.

From the source checkout, run both sets of fixture checks with Node 22 or newer:

```sh
node --test test/research-bibliography-management/scripts/check-authority-freshness-and-interchange-replay.test.mjs
```

## Authority crosswalk

Import `replayAuthority(bytes, sha256)` from `scripts/check-authority-freshness-and-interchange-replay.mjs`. The helper takes bytes rather than paths. Use compact UTF-8 JSON as serialized by `JSON.stringify`, plus one LF, up to 64 KiB. The exact top-level members are `schemaVersion: 1`, `persons` (`{id,name}`), and `claims`. Use stable `fixture:` person and subject IDs. Each claim has `kind`, `subject`, literal `raw` text, `month` (`YYYY-MM` for `affiliation`, otherwise `null`), `candidates`, and `decision`. A candidate has `id` and `evidence`, an array of `fixture:source#anchor` locators. Candidate IDs are fixture ROR IDs (`fixture-ror:`) for `organization` and `affiliation`, fixture ORCIDs (`fixture-orcid:`) for `orcid`, and declared person IDs for `work`.

- Keep a parent and hospital as separate candidate IDs; a raw abbreviation can name both without accepting either.
- Supply `null` for no decision. A fixture decision `{id,evidence,record}` must identify an exact candidate and one of that candidate's evidence locators, plus a separate decision locator. Competing evidenced candidates in the same claim block the decision; the same ORCID cannot be bound to two people.
- Distinguish `recorded-match`, `source-supported` without a recorded decision, `conflict`, `unresolved` candidates without evidence, and `absent` candidates. Keep original labels, dates, candidate IDs, and locators in all observations. `exportLinks` contains only exact work-to-person bindings with a supplied decision. The helper neither infers links from names or titles nor renders an export file.

## Collection freshness

Use `reviewExportFreshness(exportBytes, exportSha256, currentBytes, currentSha256)` on two pinned compact JSON snapshots. Each records `schemaVersion: 1`, the same `collectionId` (`fixture:`), increasing integer `revision`, `settings`, and up to 512 `items` of `{itemId,citationKey}`. The supported recorded settings are `format` (`bibtex` or `ris`), `includeNotes`, and `useJournalAbbreviations` (booleans). These are fixture fields, not a reference manager's full configuration schema.

Membership compares item IDs rather than citation keys or row order. A newly added item can reuse the departed item's key without hiding the membership change. The report lists settings and surviving-item key changes separately; collision groups identify both exact and case-folded key collisions without changing stored spelling. No re-export is triggered.

## Interchange and static key parity

Before handing off the paired BibTeX and RIS drafts, run `reviewInterchangeParticles(bytes, sha256)` on the exact compact worklist bytes. The particle check looks only for `non-dropping-particle` on `bibtex.authors` in the pair's family/given subset. `withhold-pair` identifies the affected record, key, author position, and literal value. Do not delete or fold the particle into another field to make the checks pass. `no-particle-findings` is not general export readiness. Use the existing export and round-trip checks for both formats to inspect field fidelity and the common key crosswalk. A returned author field missing literal text is a mismatch, not a replacement for the held record.

For a tiny fixed draft of plain UTF-8 prose and inline `\cite{Key, OtherKey}` only, `recordStaticDraftCitations(bytes, sha256)` produces a version 1 usage manifest and the exact draft digest. It refuses comments, other TeX commands, and nested or malformed citations. For a general manuscript, supply a separately reviewed usage manifest instead. Pass the pinned manifest and the successful pinned BibTeX round-trip receipt to the existing `citation-key-preflight.mjs manifest` command. It distinguishes blocking missing citations from informational unused bibliography entries. Replay the exact BibTeX with the accent and case protection intact; neither key parity nor field fidelity checks compiler behavior or claim support.
