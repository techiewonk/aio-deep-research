# Review held supplement derivatives

Run the shared replay from the checkout:

```text
node --test test/research-supplement-packaging/scripts/check-derivative-output-provenance-review.test.mjs
```

The checker uses bounded, fictional fixtures. It does not stage a real package, open a native viewer, run a workbook engine, or publish. A clean receipt is not an approval.

## Pins, scope, and output fidelity

- **Image derivative:** Reserve output basenames before accepting replacements, including case-only collisions. The replay converts two differently sized RGBA PAM rasters into separate RGB PPM buffers. Record both SHA-256 digests, the before/after dimensions, and the dropped alpha channel. The source is never edited. This is a fixture conversion, not a general image converter or filesystem writer.
- **Accessibility inventory:** Compare relative paths and exact content pins. Route only new or changed, in-scope formats. Take temporary and scratch paths out of scope before routing by format, and distinguish unchanged from excluded or absent entries. This replay compares two supplied snapshots; the [native scoped revision replay](#native-scoped-revision-replay) discovers files first. Neither establishes accessibility.
- **Rendered findings:** Compare the pinned PDF's text operators against the ledger's expected rows. Keep zero and `Missing` separate. The receipt retains each finding's ID, expected section and page span; dropping a page leaves the note incomplete even though the resulting PDF is nonempty. A separate nonempty PDF contains only `Results`; its parsed text operators have no `Methods` rows. Reviewing it against the full ledger reports `missing-section` for `F-2` in `Methods` and assigns no page span to `F-2`. Reuse the checkout's bounded PDF writer and reader; no visual renderer is observed.
- **Workbook:** Fill an input in a separate SpreadsheetML copy, leaving the unrelated sheet and exact formula untouched. Reuse the toy workbook auditor to compare the cache to the independently computed value for its narrow supported grammar. Report `stale-cache` and leave actual recalculation `unverified`.

### Native scoped revision replay

For criterion `b7a709d1d6cf`, build snapshots by discovering files under the synthetic submission scope and hashing eligible regular files. Record why each path is excluded. Do not descend into out-of-scope or temporary directories, and do not open excluded files for hashing. In the first comparison, only the changed Word file is routed; in the second, only the new workbook is routed. The receipts retain reasons for unchanged files, temporary entries, outside paths, and unsupported formats.

This local filesystem case uses the [native replay command and scratch opt-in](supplement-accessibility-replays.md#native-format-metadata-replay) but does not require `pdftotext`. It checks routing, not document accessibility or approval.

## Draft and media checks

- **Dissemination:** Pin the held draft and exact source passages, including locators for population, interval, claim strength, and the key limitation as applicable. Compare each approved fixture sentence to the actual draft line; mark additional unmatched lines open. Keep the poster or plain-language post held, even when the configured comparisons match. Passage bindings are supplied by the fixture, not inferred evidence or scientific support.
- **Proposed recording cut:** Keep the source digest and original intervals. For a half-open cut `[start, end)`, shift wholly subsequent cues by the removed duration; keep preceding cues untouched. A qualifier intersecting the cut is flagged and omitted from the proposed cues pending review; a partially cut sentence is not silently rewritten. The replay uses locally generated silence with a separate transcript plan, not observed recording playback or an audio export.
- **Timed plan:** Check planned millisecond ranges, cue overlaps and caption gaps over narration, and whether a script passage and shot binding exist. Report proposed timestamps with review states. A reported keyboard problem is stored separately from these structural findings; keyboard operation and audio description remain `not-run`. The replay does not include a played clip or a native player observation; synchronization, actual shot fidelity and player behavior remain open.

## Replication and accessibility handoff

- Reuse the submission preflight for the display crosswalk and nonrelocatable paths. Pin a fictional dated checks profile and a README bound to the manifest. Keep documented restricted inputs separate from supplied files or expected results; they do not excuse a missing display, a path escape, or an unperformed clean rerun. The fixture profile is not a venue policy.
- For the toy PDF, preserve the original digest, add catalog language in a separate copy, and check that the cross-reference offsets and structural round trip still agree. The seeded order of drawn content differs from the planned order; this locates a structural concern but does not establish the reading order a human or assistive tool would encounter.
- `reviewFixtureDocument` checks the digest of the supplied bytes before routing by basename suffix. The replay supplies actual RTF document bytes and checks for `unsupported` with `observations: not-run`, the unchanged original digest, and no repair copy. It does not parse unsupported formats.
- PDF header association, XLSX table review, DOCX table headers, and presentation titles are unsupported in this supplied-fixture replay. See the separate [native format metadata replay](supplement-accessibility-replays.md#native-format-metadata-replay) for those cases; manual reading-order review remains open. Each accessibility or submission retest fixture applies only to the formats and evidence it actually checks.
