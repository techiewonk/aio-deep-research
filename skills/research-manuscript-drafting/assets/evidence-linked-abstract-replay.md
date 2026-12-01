# Evidence-linked abstract review

Freeze the Methods and Experiments text and confirm permission to draft from that revision. Write down the venue’s ordered headings, cap, and counting rule before cutting prose. Choose the primary result from the exact experiment, including its denominator, effect unit, and scope. Keep the locator in a separate review record, not in the citation-free abstract. Check other claims against their own source passages; a matching number does not establish a matching claim.

## Replay a fictional paper

From the repository root, run `node skills/research-manuscript-drafting/scripts/check-evidence-linked-abstract-replay.mjs --replay`. This read-only replay uses only the paper below. Its report pairs the rendered abstracts with their actual body-word counts, open findings, and source locators. The digest is SHA-256 over the source record serialized as compact UTF-8 JSON. A locator identifies one exact passage within that revision.

- **Full paper:** extract the required passages into five headings under a 250-word cap. Keep the denominator and the qualification verbatim.
- **Conference Call A:** start with the expanded draft, then cut optional whole passages until it meets the 180-word cap. Never cut the required primary result. **Call B** asks for different headings and a 120-word cap; use its own profile with the same source result.
- **Chinese call:** use the parallel Chinese source passages and a 200-word cap. Count word-like segments with Node’s `Intl.Segmenter('zh', { granularity: 'word' })`; this is the fictional call’s rule, not a conversion from characters or a general venue default. English profiles count whitespace-separated body words. Headings and the locator report are excluded in every profile.

This is a literal extractive review, not a verifier for free-form prose, translation equivalence, or scientific validity. A human must review any paraphrase or unverified claim. Passing format does not override a changed result passage. The fictional fixture grants no approval for a real draft.

## Fixed source record

```json
{
  "title": "Bench comparison of two paper-tray inserts (fictional)",
  "resultLocator": "Experiments / E1 / Table 1 / primary row",
  "passages": [
    {"locator":"Introduction / 1", "role":"background", "required":true, "en":"Paper trays can flex when stacked on a shelf. We compared two inserts for a small bench setup.", "zh":"纸托盘堆放时可能弯曲。本研究在小型台架上比较了两种衬垫。"},
    {"locator":"Introduction / 2", "role":"background", "required":false, "en":"The comparison arose while arranging blank paper trays for a temporary desk display. Both inserts fit the same tray outline. The aim was to choose an insert for that display, not to characterize every tray design or make a recommendation about storage outside the workshop."},
    {"locator":"Methods / 1", "role":"method", "required":true, "en":"We paired 24 trays and measured center flex for each insert under the same stack load.", "zh":"我们使用二十四个托盘进行配对比较，并在相同堆载下测量两种衬垫的中央挠度。"},
    {"locator":"Methods / 2", "role":"method", "required":false, "en":"We labeled each tray before loading it and kept the loading position fixed throughout the comparison. For each trial, the same stand supported the tray, and the same ruler was used to read the position of the center before and after placing the stack."},
    {"locator":"Experiments / E1 / Table 1 / primary row", "role":"result", "required":true, "en":"In experiment E1, insert B reduced mean center flex by 2 mm versus insert A across 24 paired trays, under dry bench conditions only.", "zh":"在实验 E1 中，基于 24 个配对托盘，衬垫 B 相比衬垫 A 使平均中央挠度减少 2 毫米，仅限干燥台架条件。"},
    {"locator":"Experiments / E2 / Table 2 / secondary row", "role":"result", "required":false, "en":"A separate timing check, experiment E2, recorded 2 seconds for unloading an empty tray. This check was performed after the bench comparison using a separate timer. It was entered in a different table and was not treated as a second measure of tray flex.", "zh":"另一项计时实验 E2 记录的空盘卸载时间为 2 秒。"},
    {"locator":"Discussion / 1", "role":"limitation", "required":true, "en":"The bench comparison did not include humid storage or a prolonged load.", "zh":"台架比较未涵盖潮湿储存或长时间加载。"},
    {"locator":"Conclusion / 1", "role":"conclusion", "required":true, "en":"Insert B is the better choice for this dry display setup if lower center flex is the priority.", "zh":"在此干燥展示环境中，如果优先考虑降低中央挠度，宜选用衬垫 B。"},
    {"locator":"Conclusion / 2", "role":"conclusion", "required":false, "en":"The team recorded the display layout so the same arrangement could be used again. This choice concerns the particular load and supports in the bench setup; it does not settle how the two inserts would compare on a different shelf or with a different stack."}
  ]
}
```

## Annotated slot review

Use this route for a frozen, already written abstract, not for literal extraction from a paper. Record the venue rule locator, cap and required headings. Annotate each result slot with its one-based line and exact abstract quote, expected and reported result IDs and locators, and the force of any secondary assertion. Reannotate changed text before replaying it.

In the [tray example](frozen-manuscript-handoffs.md#abstract-check-venue-fit-separately-from-fidelity), the toy whitespace cap includes headings (single-word `Heading:` lines). The 156-versus-150 count, missing primary interval and conclusive wording for an inconclusive secondary finding are independent findings. A blue-tray estimate in an all-tray slot is a subgroup mismatch; swapped roles do not become acceptable if the headings pass. Use the actual venue's rules outside the replay.

## Title and Abstract preflight

Pin the exact held title catalog and run the same query over the complete catalog. A match grounds candidates in the located source; a completed empty result permits brainstorming, not a novelty claim. Missing or changed inputs are unresolved, not empty. Review title pairs for design, topic, comparison, setting and scope in both languages; do not add findings. Derive index terms from that same bounded account.

For a [submitted Abstract field](draft-preflight-and-outreach.md#evidence-and-manuscript-preflight), distinguish replacing an explicit placeholder from refining existing prose. Check the toy whitespace cap, primary null and its interval, and disputed secondary wording separately. Do not write back without exact-revision approval. For the [localized replay's second JSON record](study-narrative-and-abstract.md#abstract), check format separately from the readiness of separately pinned Method and Experiments text, including literal required line excerpts. A current but unresolved component blocks. Its citation-free rule recognizes only fixture markers (`[@key]`, `[1]`, `\cite{key}`); the English and Spanish body counts exclude headings and title. Trim optional excerpts first; keep scope, units, primary result and uncertainty. If required evidence alone exceeds the cap, leave length open. None of these checks judge translation quality or semantic support.

## Held bilingual package

Use the [shared derivative method](held-result-outreach-formats.md#held-derivative-review) for fidelity. The [package replay](derivative-and-methods-provenance.md#prepare-a-derivative-fidelity-record) additionally checks one unstructured `en` and one `zh` abstract. Each has an independent positive cap: English counts word tokens (including allowed internal apostrophes, hyphens and decimal points), Chinese counts Han code points. An internal line break or zero counted units is a finding; these are fixture conventions, not venue rules.

Bind `files.record` to the exact source, nonempty editable bytes, PDF-surrogate bytes and both abstract pins. Distinguish missing from stale records. An optional `files.submission` ID names only a held local selection: its package digest binds source, editable, PDF surrogate, English and Chinese pins in that order, and resolves only if the file record is current and neither abstract has field or locale findings. Review status is separate. No PDF validity, layout, bilingual meaning, submission or authorization is demonstrated by matching bytes.
