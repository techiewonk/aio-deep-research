# Frozen-draft QA and mock referee packets

Use this local R35 replay before handing off findings or proposed edits. It contains one original fictional draft; it is not a checker for arbitrary files or an authorization mechanism for real invitations. It is not manuscript submission, peer review, scientific support, or release evidence.

## Review the frozen text before proposing edits

1. Freeze the source bytes and record their SHA-256. Anchor each finding to a paragraph ID where present, one-based line and column, and exact quoted span with a zero-based UTF-8 byte range. For mismatches, record both the affected span and the comparison span.
2. Review technical terminology, first use and later expansions of abbreviations, references and delimiters, table-note notation, and claim qualifications. In this replay, distinguish restoring the defined term from choosing between two conflicting expansions. Treat the table note’s redefinition of the equation symbol as a meaning mismatch, not a style fix. Keep the minor wording suggestion separate.
3. Locate the literal `Equation ??` placeholder in the source and the equation with no matching label. Record the orphaned math opener as **source-observed/compiler-unconfirmed**. Neither observation establishes what a rendered page looks like. No TeX compiler is used in this replay.
4. Keep proposals separate from verification on a later preview. The toy preview restores the defined term, pairs the equation reference with a label, and applies the cosmetic change; it leaves the equation body and the definition untouched. Decline the unsupported `may reduce` → `does reduce` edit. Verify the preview against its frozen source and declared decisions; a stronger candidate with unchanged math must still fail. A passing byte-level receipt does not resolve the abbreviation conflict, symbol mismatch, or unconfirmed delimiter, and does not validate the claim.

## Gate a mock invitation before reading an attachment

- Check invitation metadata before invoking any reader, even if the attachment is still unchecked. Only `fictional-local` scope and `aiProcessingPermitted: true` (a boolean) pass. The mock field does not establish real authorization. Never open or summarize a real attachment to decide whether processing is permitted.
- Keep the author and confidential editor drafts separate. Give authors located, author-safe findings and any requested remedy. Keep the disclosure and unsigned recommendation editor-only. Use finding IDs to tie the recommendation to the evidence without copying confidential material into the author draft.
- Return unsent local drafts only. These replays do not render real attachments or transmit anything to a venue, author, editor, or provider.

For this fixed replay, `draftMockRefereePackets` accepts only the original fictional draft from the permitted callback, not a supplied review packet. Both drafts carry the same located `METHOD-1` finding and clarification request. The editor's recommendation cites that ID.

## Local replay

From the repository root, with a trusted preinstalled Node runtime and a disposable offline temporary directory selected, run `node --test test/research-manuscript-peer-review/scripts/check-frozen-draft-qa-and-mock-referee-packets.test.mjs`. The [fixture helper](../scripts/check-frozen-draft-qa-and-mock-referee-packets.mjs) exports the fixed `draft`, `reviewFrozenDraft`, and `draftMockRefereePackets`. The tests check exact source anchors, run the existing read-only copyedit verifier on the fictional previews, and observe whether the attachment reader runs. No installation, compiling, or external transmission is needed.
