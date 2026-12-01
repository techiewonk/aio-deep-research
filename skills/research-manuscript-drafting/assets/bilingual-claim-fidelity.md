# Bilingual claim fidelity

Use this synthetic Chinese–English example to separate wording changes from changes to what a Results paragraph claims. The trial, citation keys and reviewer records are fictional. The source names the trial and has a separate bilingual disclosure of simulated automated copyediting assistance and author responsibility.

## Accept wording-only proposals

The independent controls remove an extra space in `在 本次试验中，` at `[23,45)` and add a comma after `In this trial` at `[281,295)`. In the combined wording pass, remove the repeated framing and vague attribution in both paragraphs (`值得注意的是，据说，` and `it is worth noting that, according to some, `) and use `此外，` in place of `关于这一点，`. This removes filler without inventing an attribution. Preserve the technical terms `平均处理用时` / `mean processing time` and `队列长度` / `queue length`.

The revised paragraphs still report 0.2 seconds lower with a 95% interval from −0.6 to 0.2 seconds. Queue length **could** correlate with processing time; the design **cannot** rule out a staffing change. Each synthetic citation still attaches to the measured result, not to the association. Both lines of the assistance disclosure remain byte-for-byte unchanged.

## Hold substantive proposals for review

These are the half-open, zero-based UTF-8 byte ranges of the replacement spans in the frozen source (LF line endings), not character positions or offsets in the candidate. The proposal IDs use the `zh-` or `en-` prefix followed by the reason in the table. Each language and reason is tested independently. The English hedge and unit changes are also tested together in one sentence and must produce two findings, not one.

| Prepared review reason | Chinese source bytes | English source bytes | What changed |
| --- | --- | --- | --- |
| `altered-hedge` | `[189,222)` | `[444,459)` | Tentative wording becomes definite (`可能` → `确实`; `could correlate` → `does correlate`). |
| `lost-unit` | `[103,113)` | `[364,381)` | Deletes the measured effect's unit but leaves its value and the interval intact. |
| `changed-citation` | `[147,156)` | `[420,429)` | Substitutes a different key at the same proposition. |
| `lost-interval` | `[110,147)` | `[381,419)` | Deletes the interval qualifier but leaves the effect and citation. |
| `flipped-direction` | `[93,102)` | `[368,381)` | Turns shorter/lower into longer/higher. |
| `weakened-limitation` | `[246,276)` | `[511,555)` | Claims the design rules out most staffing changes. |
| `strengthened-association` | `[189,222)` | `[444,485)` | Replaces a tentative association with a claim of determination. |
| `flipped-negation` | `[252,264)` | `[522,537)` | Changes “cannot rule out” to “can rule out.” |
| `moved-citation` | `[147,222)` | `[419,485)` | Moves the same key from the measured result to the association. The ranges cover both sides of that proposition boundary. |

The existing claim-scope checker reports `current-claim-support-needed` separately for each prepared substantive decision, carrying its proposal ID and source range. The underlying copyedit verifier also flags the changed citation key and removed interval as literal-token changes. Moving an unchanged key can pass the literal-token check: inspect the claim that the citation now follows. A proposal to remove the bilingual disclosure at `[571,733)` is rejected as outside the Results scope, even with a wording-only label.

## Reproduce and interpret

From the repository root, run `node --test test/research-manuscript-drafting/bilingual-claim-fidelity.test.mjs`. The fixture freezes the source, writes a separate candidate, pins the exact source/candidate and review records, and checks that verification writes back to none of them. `approved` in the synthetic worklist means the literal edit was included for evaluation, not that an author accepted the resulting claim. The substantive decisions are prepared inputs, not automatic semantic diagnoses or authenticated reviewer judgments. For actual copyediting, keep the frozen original, the proposed change and its location, and the assistance disclosure. A bilingual reviewer and the author must confirm meaning and citation attachment on the exact revision; keep substantive changes out of the wording-only pass and require current evidence review before accepting them.
