# Frozen section citation coverage

Use this optional check before drafting from a frozen H3 plan. It reports which sections have declared direct support and current approval, which need verification or narrower wording, and which lack support. It never edits citation allocations, moves references, retrieves sources, or approves a revision itself.

## Inputs and invocation

Pass three version 1 JSON records from trusted local storage. Take each expected SHA-256 from an independent freeze or review handoff, not from the file you are trying to verify. Hashes cover exact bytes, including line endings and whitespace. The review must have been separately recorded by the reviewer; an `accepted` field is a declaration, not a signature.

```text
node skills/research-manuscript-drafting/scripts/check-frozen-section-citation-coverage.mjs CORPUS CORPUS_SHA256 PLAN PLAN_SHA256 REVIEW REVIEW_SHA256
```

- **Corpus** (`kind: frozen-citation-corpus`): `schemaVersion: 1` and `citationKeys` (1–128). Use one exact bibliography key per distinct held paper; no key aliases or case collisions. This is a frozen inventory, not a bibliography export or proof of holdings.
- **Plan** (`kind: frozen-section-citation-plan`): `schemaVersion: 1`, `corpusSha256`, and `sections` (1–64). Each section needs a `chapterId`, a unique `h3Id`, a `hook`, one `intendedClaim`, `allowedKeys`, `citations`, and `suggestedKeys`. Each array holds at most 32 entries. Allowlist and suggestion keys must be held and distinct in their respective lists. A suggestion cannot also be cited in the same H3.
- **Review** (`kind: frozen-section-citation-review`): `schemaVersion: 1`, `corpusSha256`, `planSha256`, `reviewerId`, and `decision` (`accepted`, `pending`, or `declined`). Approval covers the whole plan. Any byte change, including an edit to a hook, citation occurrence, or allowlist, makes the old approval stale.

Example section, using fictional records:

```json
{
  "chapterId": "inventory",
  "h3Id": "compare-shelves",
  "hook": "Compare the shelves",
  "intendedClaim": "The amber shelf has fewer blocks than the blue shelf.",
  "allowedKeys": ["BlueLog"],
  "citations": [{"key": "BlueLog", "locator": "folio 2", "judgment": "indirect"}],
  "suggestedKeys": ["AmberLog"]
}
```

A citation is an observed allocation with a key, a locator, and a declared reviewer judgment about the H3's intended claim: `direct`, `indirect`, or `misaligned`. Record existing partial support as `indirect`; do not label it `direct` for the broader claim. Use an empty `citations` array when nothing is allocated. The checker does not assess source content, check that a locator resolves, or infer that several indirect citations together establish a claim. Use the bibliography key preflight separately for recorded manuscript uses; global key presence does not authorize local use.

## Reading the report

- `bind`, `verify-or-narrow`, and `block` describe the route based on in-scope evidence only. `draftClearance` is the gate for this check. Even a `bind` route is withheld without a current accepted review or if the section has a scope violation or a misaligned use.
- A held key outside the H3 allowlist is reported as `out-of-scope-key`; a key absent from the corpus is `unheld-key`. Neither counts as support. An accepted review of the revised bytes cannot override the scope rule. To clear, correct the allocation or explicitly change the scope and record a fresh review of the corrected plan with direct support.
- `unusedKeys` means no recorded occurrence anywhere, not merely no supporting occurrence. A misaligned or out-of-scope held key therefore is still used. Suggested keys are preview-only: they do not count as used or as support.
- Chapter rollups deduplicate in-scope support by key within each evidence class. A key may be direct for one claim and indirect for another; the two lists are not additive. `indirectOnly` means at least one indirect key and no direct key. The rollups describe declared evidence, not approval. Cross-H3 reuse lists all recorded locators for a reused held key, with its judgment and scope flag; repeats inside a single H3 alone do not trigger a reuse entry.

Exit `0` means every H3 cleared this check; exit `1` returns a JSON report with one or more blocked H3s; exit `2` rejects invalid inputs or pins without a report. Each file is bounded to 64 KiB and must be strict UTF-8 JSON without a BOM, duplicate members, extra fields, or more than eight levels of nesting. No result substitutes for source review or any other manuscript readiness gate.
