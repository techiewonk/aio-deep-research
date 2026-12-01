# Held citation audit

Use these offline helpers when you have a frozen manuscript citation manifest and separately held lookup traces. From the checkout root, run `node --test test/research-citation-verification/scripts/check-held-citation-metadata-and-provenance.test.mjs` for fictional examples. Import the three functions from `skills/research-citation-verification/scripts/check-held-citation-metadata-and-provenance.mjs`. Keep the manuscript revision, provenance of the input records, exact held bytes or digests, and lookup scope alongside the output. Receipt IDs are references into that held evidence, not proof that it exists or came from an independent process.

## Compare held bibliographic metadata

Pass `auditHeldMetadata({ manifest, indexes, traces, claimedBlinded })` the complete declared list of cited keys, including any without a return. Each row contains `key`, `title`, ordered `authors` (full display strings), integer `year`, and the existing `passageSupport` label. Supply the required `indexes` even if one was unavailable. Each trace binds a `key`, `index`, and distinct `receipt` to a lookup outcome:

- `records`: `candidates` contains one or more `{ title, authors, year }` records. One candidate yields `match` or `conflict` and side-by-side deltas; multiple candidates yield `ambiguous` without choosing one.
- `no-match`: a held attempt returned no candidate; `candidates` is empty. This is not a claim of nonexistence.
- `unavailable`: the held record explains why the attempt could not be completed; `candidates` is empty. If no trace is supplied for a declared key and index, the checker reports `unverifiable` instead.

The comparison is exact and does not sort author arrays, reconcile aliases, or infer identity from title alone. `fullCoverage` is scoped to the declared manifest and indexes: every slot has a usable trace, even if the return conflicts, is ambiguous, or contains no match. `metadataCleared` is stricter: all required comparisons for that key match; it does not clear a citation for use. Passage support is carried forward unchanged. `claimedBlinded: true` yields `isolation-unverified`; offline comparison does not establish isolation. Supply normalized fields from a separate parser or transcription; the example test reuses a limited BibTeX replay for pinned literal records, not a general BibTeX or TeX parser.

## Keep unverified leads out of the metadata worklist

Pass `intakeHeldLeads({ leads, decisions })` rows with `id`, `discoveryReceipt`, `recordId`, `title`, `authors`, and `year`. Without a decision they remain `unverified-lead`. A held decision binds `leadId` to a distinct `reviewReceipt` and either `outcome: 'unresolved', record: null` or `outcome: 'matched'` with a held `record` containing `recordId`, `title`, `authors`, and `year`. Use independently matched evidence for the decision; a different receipt ID alone does not establish independence. This bounded route advances only a held match with exact record ID, title and ordered authors; it returns the held year and any year delta. Advancement sends the corrected record to a metadata worklist, not to a bibliography or publication.

## Preserve edition and translation provenance

Pass `recordHeldTranslation({ original, translation, inference })` an `editionId`, ISO `datedOn`, `language`, exact `locator`, and `revisionSha256` for each edition. The later translation references `originalEditionId`; the inference records its `statement`, `translationPhrase`, `translationEditionId`, and two caller-supplied flags, `dependsOnWording` and `ambiguousWording`. If both flags are true, the inference is `unresolved-translation-ambiguity`; otherwise it is `not-assessed`, never automatically supported. The helper does not evaluate translation quality or establish access, rights, permissions, or human review.
