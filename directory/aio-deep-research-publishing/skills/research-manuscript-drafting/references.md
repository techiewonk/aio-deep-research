# research-manuscript-drafting references

Worked examples and method guides for the research-manuscript-drafting skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="abstract-coaching-and-build-diagnostics"></a>

## Abstract coaching and exact-candidate build checks

### Learn the structure, not the claims

Confirm that each exemplar is authorized for coaching and record its permitted use against the exact text. Label the rhetorical moves in each abstract before comparing them. Keep exemplar IDs out of the project citation trail. Draft with project evidence only, and record an edit by revision, sentence, exact before/after text and evidence ID. Log rejected transfers separately so reviewers can see what was considered and why it was excluded.

#### Worked exercise: a fictional library check

Both exemplars below were written for this exercise and authorized for **structural guidance only**. All results are fictional. The shared pattern is **question → bounded observation → limitation**; the transfer is the order of those moves, not the measurements, certainty or wording. Draft for library volunteers who need to know whether the result extends beyond the observed shelf.

```json
{
  "exemplars": [
    {
      "id": "EX-1",
      "use": "structural-guidance-only",
      "sentences": [
        { "move": "question", "text": "We asked whether colored tags made sorting easier." },
        { "move": "bounded-observation", "text": "Sorting time fell by 40% in one trial." },
        { "move": "limitation", "text": "We did not test other tag designs." }
      ]
    },
    {
      "id": "EX-2",
      "use": "structural-guidance-only",
      "sentences": [
        { "move": "question", "text": "We asked whether larger icons helped readers find map keys." },
        { "move": "bounded-observation", "text": "Nine of twelve readers located the key on the first try." },
        { "move": "limitation", "text": "The exercise used only one printed map." }
      ]
    }
  ],
  "projectEvidence": [
    { "id": "P-1", "locator": "practice-check sheet, rows 1–10", "text": "On one practice shelf, volunteers matched eight of ten books to the correct labels." },
    { "id": "P-2", "locator": "practice-check sheet, scope note", "text": "No other shelves were checked." }
  ],
  "seed": [
    "We checked whether shelf labels helped volunteers put books in the right place.",
    "The labels improved sorting.",
    "No other shelves were checked."
  ],
  "draft": [
    "We checked whether shelf labels helped volunteers put books in the right place.",
    "On one practice shelf, volunteers matched eight of ten books to the correct labels.",
    "No other shelves were checked."
  ],
  "citationTrail": [
    { "sentence": 2, "id": "P-1" },
    { "sentence": 3, "id": "P-2" }
  ],
  "edit": {
    "location": "r1 skeleton → r2 abstract, sentence 2",
    "sentence": 2,
    "before": "The labels improved sorting.",
    "after": "On one practice shelf, volunteers matched eight of ten books to the correct labels.",
    "evidence": "P-1",
    "reason": "The sheet has no comparison group or baseline, so it supports a match count, not improvement."
  },
  "rejectedTransfer": {
    "exemplar": "EX-1",
    "sentence": 2,
    "text": "Sorting time fell by 40% in one trial.",
    "decision": "reject-from-draft-and-citation-trail",
    "reason": "The held practice sheet contains no timing data."
  },
  "selfCritique": "The seed overstated what the count showed. The revision tells volunteers what happened in plain language (eight of ten on one shelf) and says what was not checked. It cannot establish that labels caused the matches or that the result will hold on another shelf."
}
```

### Keep build diagnostics separate from rendered review

Use the exact approved class and freeze the source, bibliography and figure inputs for each build. Keep the raw compiler log and hash it alongside the PDF, manifest and venue limit. For a successful build with an overfull table or font substitution, record the raw log line and message against that PDF digest. Do not mark those warnings resolved just because the compiler returned zero. Record rendered review separately: `not-performed` until someone reviews the actual pages of that PDF. A warning excerpt is not a visual diagnosis of clipping or glyph legibility.

Use a page counter on the candidate itself, and bind the observed count and supplied cap to its digest. Changing the figure invalidates the prior receipt even before the rebuild. Build again, remeasure, and retain the old receipt as history only. A new candidate above the cap is blocked; a passing count alone does not imply readiness.

The offline exercise uses a synthetic local class over `article`. One candidate produces both warnings; a separate clean pair changes only a figure's height while holding the one-page limit fixed. Runtime records include exact PDF and raw-log digests, line-located warnings and measured counts. An opt-in run requires trusted preinstalled `AIO_TEST_PDFLATEX` and `AIO_TEST_PDFINFO` paths and a disposable `AIO_TEST_PDF_SCRATCH` directory; no install or browser is needed. Set `AIO_FRAGMENT_KEEP_BUILDS=1` to keep the raw logs, candidates and receipts in that scratch directory for inspection; otherwise the test removes them. These are fixture observations, not venue approval or rendered QA.

<a id="audience-and-register-copyedit"></a>

## Audience and register copyedit

Use this pass to make a passage easier for a named audience to read without silently changing what it says. Preview a separate candidate; do not overwrite the source.

### Review rubric

1. Name the audience, the passage's purpose, its language, and any requested register. At first use, mark terms that readers need to understand the point. Keep the technical term and add an author-confirmed gloss outside any quotation. If a term is not essential, consider leaving it in the technical notes, but only if its omission does not change the reported result or scope.
2. Record the comparison, amount and unit, uncertainty (including hedges, negation and bounds), study limits, and the citation with its claim. Also mark any exact domain idiom or quotation that needs to survive. Read the candidate against those anchors; retaining a number or citekey alone is not enough.
3. Preview each replacement with its exact `before` and `after` text, zero-based half-open UTF-8 source byte range, and reviewer decision and reason. Compare retained text at its candidate range as well; earlier edits can shift it. Mark ambiguous glosses or claim changes for review rather than guessing. Only `approved` edits enter the candidate; `declined` and `pending` edits stay out.
4. Pin source and candidate bytes separately with SHA-256. Review the worklist for those pins and record its own SHA-256. Use the existing verifier to check the approved reconstruction and selected literal tokens. It can lock one declared `protectedSpan` per run; repeat against the same source and candidate pins for additional spans. Refresh decisions when bytes change.

### Synthetic examples

These examples are invented editorial exercises, not evidence or references to look up.

| Audience or brief | Preview and decision |
| --- | --- |
| Nonspecialists reading a sensor pilot | Replace `yielded an estimated reduction` with `estimated a reduction`. Retain `6 s versus the fixed schedule`, `(interval: −1 to 13 s)`, and `on dry days only`. |
| City budget staff reading a route audit | Define `headway` (time between buses at a stop) and `dwell time` (time a bus stays at a stop). Keep their application `for each route` and the quote `“a scheduling aid”`. |
| English and Spanish abstracts | Trim `It is worth noting that the` to `The` and `Cabe señalar que los` to `Los`, respectively. Keep `7 routes` / `7 rutas` and `did not rise` / `no aumentaron`. Decline revisions that change the count, omit negation, or switch the abstract's language. |
| Formal report register | Replace `What we got is` with `The observations are`. Retain `consistent with`; decline `proof of` because it upgrades the claim. |
| Domain grammar pass | Correct agreement in `was plotted` and the article in `on a same scale`. Protect `burstier` in `Queue A traffic is burstier than Queue B traffic`; `busier` changes the comparison. |
| Chinese research prose | Replace `至于另一方面的情况，` with `就尾部表现而言，` and split at `，但记录` → `。记录`. Keep `与轮询调度相比`, `批量调度的尾延迟`, `可能更低`, and the night-shift limit. |
| Library visitors reading a kiosk trial | Of `churn`, `dwell`, `jitter`, and `debounce`, escalate `churn` and `dwell` for first-use definitions. Keep the other two in the technical notes. The shorter list of measures does not change `It covered one branch on weekdays only.` |

Use a separate grammar-only control. In the checkout exercise, `was` → `were` passes. Independently decline `could` → `will` at source bytes `[42, 47)`, deletion of ` s` at `[55, 57)`, and the changed citekey at `[58, 76)`. Attempting to apply each edit against its locked span yields a finding at that exact source range.

### Run from the checkout root

```sh
node --test test/research-manuscript-drafting/audience-and-register-copyedit.test.mjs
node skills/research-manuscript-drafting/scripts/verify-copyedit.mjs SOURCE CANDIDATE WORKLIST
```

A clean report means the candidate matches the declared approved edits and the verifier's literal checks. It does not choose definitions, detect language or authorship, score readability or scientific quality, verify citation support, independently decide whether the claim survived, or authenticate the reviewer.

<a id="bilingual-claim-fidelity"></a>

## Bilingual claim fidelity

Use this synthetic Chinese–English example to separate wording changes from changes to what a Results paragraph claims. The trial, citation keys and reviewer records are fictional. The source names the trial and has a separate bilingual disclosure of simulated automated copyediting assistance and author responsibility.

### Accept wording-only proposals

The independent controls remove an extra space in `在 本次试验中，` at `[23,45)` and add a comma after `In this trial` at `[281,295)`. In the combined wording pass, remove the repeated framing and vague attribution in both paragraphs (`值得注意的是，据说，` and `it is worth noting that, according to some, `) and use `此外，` in place of `关于这一点，`. This removes filler without inventing an attribution. Preserve the technical terms `平均处理用时` / `mean processing time` and `队列长度` / `queue length`.

The revised paragraphs still report 0.2 seconds lower with a 95% interval from −0.6 to 0.2 seconds. Queue length **could** correlate with processing time; the design **cannot** rule out a staffing change. Each synthetic citation still attaches to the measured result, not to the association. Both lines of the assistance disclosure remain byte-for-byte unchanged.

### Hold substantive proposals for review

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

### Reproduce and interpret

From the repository root, run `node --test test/research-manuscript-drafting/bilingual-claim-fidelity.test.mjs`. The fixture freezes the source, writes a separate candidate, pins the exact source/candidate and review records, and checks that verification writes back to none of them. `approved` in the synthetic worklist means the literal edit was included for evaluation, not that an author accepted the resulting claim. The substantive decisions are prepared inputs, not automatic semantic diagnoses or authenticated reviewer judgments. For actual copyediting, keep the frozen original, the proposed change and its location, and the assistance disclosure. A bilingual reviewer and the author must confirm meaning and citation attachment on the exact revision; keep substantive changes out of the wording-only pass and require current evidence review before accepting them.

<a id="chinese-proposed-display"></a>

## 中文稿件计划：保留拟议图位，暂缓起草

本练习为一篇关于样卡整理的虚构稿件安排两个图表位置。正文拟用中文 Markdown；下表仅为计划页，不是稿件正文，也不是图表成品。

| 顺序与小节 | 计划中的图表位置 | 状态与起草范围 |
| --- | --- | --- |
| 1. 样卡与编号（`cards`） | 表 1（`table-cards`），置于编号说明之后 | 已有清单证据，可供审核。若起草，使用「样卡」「编号」两列，并按编号排列；不在表中列出分页结果。 |
| 2. 分页检查（`pagination`） | 图 1（`figure-pages`），预留在分页检查说明之后 | **拟议，未实现**（`source: null`）。位置可以先审核；暂不写依赖分页功能的段落、图注或绘图代码。 |

登记三条待审陈述：`card-count`、`card-order` 对应清单证据；`page-split` 依赖未实现的分页功能，`evidence` 为空。责任人 `pagination-owner` 须补齐实现及可核查证据，或请计划审核人批准删除该陈述和预留图位。即使当前版本的两个位置都获批，图 1 仍是拟议项，不能把缺口写成结果。

### 固定的合成输入

下列三个代码块分别是一份 UTF-8 文件的内容；每行使用 LF，文件以一个 LF 结尾，不含 BOM 或围栏。陈述清单列出待审措辞，不是已经核实的正文。

```text
清单含四张样卡。
四张样卡按甲、乙、丙、丁编号。
分页器按编号顺序将四张样卡分为两页，每页两张。
```

```text
样卡清单：甲、乙、丙、丁；共四张。
排列顺序：甲、乙、丙、丁。
```

仅用于测试放行分支的**反事实证据快照**如下；不代表实际补齐了实现，也没有运行分页器。

```text
样卡清单：甲、乙、丙、丁；共四张。
排列顺序：甲、乙、丙、丁。
分页核验记录：第 1 页为甲、乙，第 2 页为丙、丁；每页两张。
```

### 本地复验

在仓库根目录运行：

```sh
node --test test/research-manuscript-drafting/chinese-proposed-display.test.mjs
```

测试使用[稿件计划检查器](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs)。它核对文件的 SHA-256、零起点且不含终点的 UTF-8 字节区间，以及独立审核记录中的计划 SHA-256。测试中的审核声明是模拟数据，不是真实授权。

- **基线：** 无审核时停止；即使声明批准这一版的两个位置，仍报告 `display-proposed`、`missing-evidence` 和 `open-claim-item`，保留图位与缺口责任人。
- **分别移动表 1 和图 1：** 每次只动一个位置；旧批准对新计划均失效，未移动的位置不变，拟议状态和缺口仍在。
- **反事实对照：** 补入假设的核验记录后，旧批准仍不足；同一新计划的批准与当前证据同时具备才通过。给证据快照多加一个换行也会使其失效，即便计划批准仍匹配。

检查器只核对给定的标注、字节和声明是否一致，不判断证据是否充分，不认证审核人，也不生成图、正文或投稿件。实际复用时，由责任人核查功能实现，再由审核人查看两处位置和证据，针对新的精确计划版本记录决定。

<a id="comparative-results-handoff"></a>

## Comparative Results handoff

Freeze the Methods identity and complete run roster. For each row carry the run ID, role, domain or experiment family, unit, method, baseline, lineage and exact source locator into the table. Reconcile each narrative contrast with its own row, locator and baseline; neither a matching number nor a nearby domain establishes provenance. Keep original and reproduced measurements distinct, and show why each sensitivity run was made. Lead with the prespecified primary result, even when adverse; keep supporting, validation, ablation, generalization and sensitivity roles distinct rather than promoting favorable checks. These cases reconcile fictional declarations, not scientific support or rendered displays.

### Run-specific intervals and deltas

In the [run roster replay](#comparative-results), retain each run's exact interval and declare its delta as absolute (`estimate − baseline` in the result unit) or relative percent (`100 × (estimate − baseline) / baseline` with nonzero baseline). The exercise expects exact integer deltas, not publication rounding. Bind the caption to run provenance and identify independent reproduction there, preserve observational qualification, and tie each sensitivity row to its own assumption.

### Selective table and narrative

In the [board replay](references-2.md#results-table-and-narrative), lead with eight tiles versus ten on the prespecified board, down two. Keep the original frame-removal and repeat contrasts (three and four fewer), and use the wide board's own 14-versus-15 comparison. If its baseline is absent, withhold that contrast. This replay expresses relative change as the fraction `(observed − baseline) / baseline`, not a percent or percentage-point conversion; keep the ledger's uncertainty and units. Give table-only details a reason: the five repeated descriptive rows aid lookup, and alternate sensitivity does not answer the primary question. A proposal's planned count is not measured; an unlinked measured assertion stays unsupported. Inventory missing declared display destinations separately, without claiming a rendered reference was checked.

<a id="contribution-methods-and-outline-review"></a>

## Review contribution, Methods and outline changes

Use these handoffs with the versioned draft and evidence crosswalk. Freeze the input revisions before inspecting them. The examples below are fictional records about display cards and shelves; their locators and declarations are not scientific evidence, access grants, or human approvals. Review text and evidence independently; do not promote a consistency check to a submission decision.

### Contribution and related work

Give each reference a category, role and exact passage for its contrast. Group the bibliography by these roles in the worklist, not by whether a reference is convenient for the argument. End Related Work with the same bounded contribution that the Introduction promises. Keep a rejected stronger sentence and the evidence that could change the decision. Check citation resolution and anonymization separately before submission.

For draft `D4`, the heading “All shelves benefit from striped cards” and `Intro/2` (“No previous note counted returns after a layout change”) overreach. The toy comparison covers two display shelves, one room and seven days. Return-count data belong to the comparison, not to a claim about all shelves or why returns changed. Use the following review record:

```json contribution
{
  "draft": "D4",
  "roles": [
    {"key":"toy-layout","category":"layout walkthrough","role":"baseline and category limitation","passage":"Layout L2/§2: recorded positions without counting returns","contrast":"Positions only; our record also counts returns."},
    {"key":"toy-returns","category":"return counts","role":"close counterexample; concurrent preprint","passage":"Returns P3/§3: counted returns after changing one shelf layout","contrast":"One shelf before and after a layout change; our record compares two existing shelf layouts over seven days."}
  ],
  "gap":{"at":"D4/Intro/2","status":"contradicted","counterexample":"Returns P3/§3"},
  "rejected":{"text":"First evidence that stripes improve returns on any shelf.","requires":["P3/§3 and P3/Table 2 passage with exposure and denominators for the near-match comparison","A comparable design that isolates stripes and measures the proposed broader population"]},
  "contributions":[
    {"id":"C1","at":"D4/贡献/1","scope":"同一房间两处陈列架的七日归还记录","evidence":"R2/Table 1/two-shelf counts"},
    {"id":"C2","at":"D4/贡献/2","scope":"加边框后，归还次数并无明显变化。","evidence":"R2/Table 2/border ablation"}
  ],
  "findings":[
    {"at":"D4/标题","code":"population-overreach","evidence":"R2/Table 1/two-shelf counts"},
    {"at":"D4/结论","code":"omitted-null-ablation","evidence":"R2/Table 2/border ablation"}
  ],
  "replacementTitle":"同一房间两处陈列架的七日归还次数比较",
  "replacementConclusion":"本记录比较了同一房间两处陈列架的七日归还次数。加边框的对照未显示明显变化。",
  "holds":[
    {"at":"D4/RW/2","item":"toy-returns","reason":"citation-key-unresolved","until":"resolve the bibliography key to the supplied version and recheck the contrast passage"},
    {"at":"D4/Appendix/Availability","item":"room ledger label","reason":"anonymization-conflict","until":"check the active anonymous venue profile and supply a compliant availability statement"}
  ]
}
```

Draft a limitations transition from walkthroughs (no return endpoint) to return-count reports (different layout comparison), then state only what these two shelves contribute. The preprint passage can contradict the Introduction even while its bibliography key is unresolved. Keep the full null comparison in the measured evidence inventory and route its omission for revision; do not substitute a claim of equivalence. Leave both holds open.

### Reconcile the design, protocol and run

Use one row per Methods item, distinguishing the planned value, recorded practice, draft account and locator for each. Classify a mismatch even if the prose agrees with the protocol: the protocol is not proof of what the run did. For this observational grouped comparison, require both the observation unit and the layout grouping/assignment unit. The shelves already had their layouts; neither cards nor shelves were randomized. Report an association only. Distinguish omissions from protocol deviations and require the rationale for unexplained deviations rather than inventing one.

```json methods
{
  "revision":"D4",
  "rows":[
    {"item":"exclusions","protocol":{"at":"P2/§3","value":"keep all"},"run":{"at":"R2/log/exclusions","value":"two cards excluded"},"draft":{"at":"D4/M1","value":"all cards included"},"finding":"omitted-exclusions"},
    {"item":"library","protocol":{"at":"P2/§4","value":"TallyLib 1.2"},"run":{"at":"R2/env/library","value":"TallyLib 1.3"},"draft":{"at":"D4/M2","value":"TallyLib 1.2"},"finding":"version-drift"},
    {"item":"missing-data","protocol":{"at":"P2/§5","value":"complete records only"},"run":{"at":"R2/log/missing","value":"slot value imputed"},"draft":{"at":"D4/M2","value":null},"finding":"unmentioned-imputation"},
    {"item":"grouping","protocol":{"at":"P2/§1","value":"shelf is layout unit; no assignment"},"run":{"at":"R2/log/design","value":"cards logged within two existing shelf layouts"},"draft":{"at":"D4/M1","value":"cards logged"},"finding":"layout-unit-omitted"},
    {"item":"design-language","protocol":{"at":"P2/§1","value":"observational"},"run":{"at":"R2/log/design","value":"preexisting layouts"},"draft":{"at":"D4/I3","value":"stripes caused more returns"},"finding":"causal-overreach"},
    {"item":"planned-covariate","protocol":{"at":"P2/§6","value":"include shelf height"},"run":{"at":"R2/model/terms","value":"layout only"},"draft":{"at":"D4/M3","value":null},"finding":"covariate-deviation"}
  ],
  "open":[
    {"item":"deviation-rationale","needed":"dated reason for exclusions, library change, imputation and omitted covariate"},
    {"item":"reporting-checklist v1/item 4","needed":"record the number of incomplete cards by shelf"},
    {"item":"D4/Results/2 adjusted claim","needed":"inspect the exact R2 PDF page and readable adjusted row, column, units and headers","report":"Adjacent crude row cannot support the adjusted claim; adjusted binding withheld."}
  ]
}
```

Make a Results-to-Methods pass before revising prose: identify the pinned PDF page, table, row and column header, then record crude and adjusted bindings separately. Do not infer a label from a neighboring row or use results prose to reconstruct an unreadable header. This example documents an unresolved binding, not an inspection of a supplied PDF.

For a notebook trace, use only the local material already available for that purpose. In the following fixture the visible payload comprises exactly three dated entries. The inaccessible attachment has no locatable contents in this handoff. Do not read it, infer its contents, copy a restricted name, or rely on it to complete the draft. The availability statement should say a restricted attachment was not used. Put only the visible locators in the reproducibility appendix and use their recorded dates for the timeline, not the manuscript edit dates.

```json notebook
{
  "steps":[
    {"step":"list display cards","date":"2001-03-01","at":"ToyLog N1/entry 1"},
    {"step":"group cards by shelf","date":"2001-03-02","at":"ToyLog N1/entry 2"},
    {"step":"tally cards per group","date":"2001-03-03","at":"ToyLog N1/entry 3"}
  ],
  "hold":{"kind":"restricted-attachment","status":"open","used":false}
}
```

For stage-to-stage code traces and separately blocking interface and undefined-objective findings, reuse `node --test test/research-manuscript-drafting/scripts/check-derivative-and-methods-provenance.test.mjs`. Keep the original chapter and both code locators when handing off an interface mismatch. Any review of a correction applies only to the reviewed chapter bytes. For the H3 non sequitur and its change in test conditions, reuse `node --test test/research-manuscript-drafting/multilingual-section-review-and-bridge.test.mjs`. For an out-of-scope key and missing comparison route before assembly, reuse `node --test test/research-manuscript-drafting/scripts/check-revision-bound-manuscript-preflight.test.mjs test/research-manuscript-drafting/scripts/check-frozen-section-citation-coverage.test.mjs`. Review findings do not edit citation membership.

### Preview a local outline append

Use the helper only on a generated revision-1 JSON snapshot (UTF-8, two-space JSON indentation, final LF, at most 64 KiB). It accepts up to 128 existing items and 64 supplied proposals. Give each candidate a canonical lowercase ASCII ID, a literal label and either `user` or `discovered` as its recorded origin. Discovery is not run here. Assign the same ID to the same topic before preview; the helper does not infer similarity, transliterate labels, or reconcile conflicting labels. A proposal that names an existing item blocks the append. Preserve existing entries, order and custom options.

`previewOutlineAmendment` returns one provisional addition per ID, with merged origins. Show that preview without saving. A separate review declaration must name the exact `baseSha256`, `previewSha256` (from `outlinePreviewDigest`) and the selected IDs. `applyOutlineAmendment` refuses a missing confirmation, a stale base, a changed preview, and unknown or duplicate selections. It returns bytes for a new revision, not an in-place edit. If separately authorized to save, read the current base, recompute the preview from the supplied proposals, and write the candidate only to a distinct new destination with exclusive creation. Do not overwrite a frozen original or treat a matching review record as identity authentication. This is a local JSON record, not a general YAML editor.

From the repository root, run `node --test test/research-manuscript-drafting/scripts/check-pinned-outline-amendment.test.mjs`. The shared fixture checks declared locator/hold consistency and replays explicit selection, multilingual preservation and stale revision rejection. It does not test reading a real PDF, authenticating permission, retrieving a record, or making a submission.

<a id="copyedit-budget-and-rule-review"></a>

## Copyedit budget and rule review

Use this read-only checker on a selected passage, not a whole manuscript. Freeze each input as a regular UTF-8 file and record its own full lowercase SHA-256. Hash the exact bytes; line endings, trailing newlines, and the order of profile entries matter. Offsets in the report are zero-based UTF-8 byte ranges, with the end excluded.

Run these commands from the repository checkout. Replace uppercase placeholders with file paths, pins, or values; quote paths or values containing spaces.

### Audit a passage and abstract

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.mjs audit PASSAGE PASSAGE_SHA ABSTRACT ABSTRACT_SHA CAP "EXPANSION" PREFERRED_ACRONYM
```

Pass plain prose for the passage and the abstract body only for the count. Supply the intended expansion and acronym, e.g. `"bench timing index" BTI`. The report locates adjacent repeated words and mismatched acronyms in exact `expansion (ACRONYM)` definitions, with `before` and `after` text. It does not guess whether an isolated acronym refers to the same concept. The abstract reports its word count, cap, and excess; a positive `overBy` means it exceeds the cap. The command returns a report, not an edited passage or abstract.

### Verify a proposed cut

Prepare a separate candidate and a version 1 `scoped-copyedit-worklist` as in [Located copyedit review](references-2.md#located-copyedit-review). Select the exact source span that must survive, such as the full failed robustness result or the phrase delimiting the estimate's applicability. Specify it in `protectedSpan`; narrow the surrounding edits so they do not overlap it. Run separately with one pinned worklist per protected span and require all checks to pass.

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.mjs trim SOURCE SOURCE_SHA CANDIDATE CANDIDATE_SHA CAP WORKLIST WORKLIST_SHA
```

Use the same unit of text for both files. The checker counts whitespace-separated tokens; a stand-alone citation marker counts as one token. Check the venue's counting convention separately if it differs. `candidate-within-cap` means the candidate passed the budget and declared-edit checks. `blocked` (exit 1) reports why the candidate is unsafe or over budget, how far the attempted candidate is over the cap (`candidateOverBy`), and how many words the retained source is still over the cap (`remainingWords`). For example, an unsafe 240-word candidate for a 300-word source and a 240-word cap leaves a 60-word gap, not a zero-word gap. Keep the source intact and ask for another cut or a cap decision; do not present the blocked candidate as the revision. Invalid inputs or stale pins also return exit 1 but do not produce a review report.

The checker neither chooses edits nor knows which clauses are scientifically necessary. Review the claim and its evidence before accepting a candidate, including qualifying words and units the literal token checker may not recognize. Nothing is written back to the source, candidate, or worklist.

### Review a pinned rule profile

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.mjs rules SOURCE SOURCE_SHA PROFILE PROFILE_SHA
```

Example profile (plain UTF-8):

```text
copyedit-rules-v1
agreement: on
compound: finite element => technical-term
```

Version 1 checks a small literal agreement pattern (`The counts/values/totals` followed by `is/was/has`) and reports the correction as `true-positive`. It also reports hyphenation suggestions for listed two-word compounds. A profile entry marked `technical-term` records that suggestion as a `false-positive`; mark a compound `review` to leave the suggestion at `needs-review` instead. These dispositions are only for these rules on the pinned inputs, not general grammar or terminology judgments. Review before approving anything; neither the prose nor its citekeys are changed by the command.

### Checkout tests

```sh
node --test test/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.test.mjs test/research-manuscript-drafting/located-copyedit-review.test.mjs
```

The first suite exercises the audit, the 300-to-240 budget and blocker, the boundary-condition check, and the pinned rule profile. The second supplies the common fidelity fixture: accept an agreement correction and independently flag the altered hedge, lost unit, and changed citekey at their exact source spans.

<a id="copyedit-localized-diagnostics"></a>

## Localized copyedit diagnostics

Keep the source frozen. Separate proposed wording from the decision to apply it, and record the basis where a change could alter meaning. The synthetic cases below use zero-based, half-open UTF-8 byte ranges on the decoded `source` string. Its SHA-256 includes the final LF. The JSON escapes inside `source` represent the actual passage bytes, not extra characters in the manuscript.

- **Consolidation:** Replace the two generic sentences and the opening of the specific sentence with one draft-supported statement. Leave the qualification and citation in place. The declined edit identifies the exact qualification and why it cannot be dropped. Use the draft excerpt as the basis for this example, not as independent evidence that the result is true.
- **Chinese wayfinding:** Replace the vague opening with a roadmap that names the two sections already in the draft. Preserve the bilingual glossary expression, equation reference, label definition, and source key at the specified source locations.
- **Bilingual proofreading:** Keep the spelling correction separate from the misleading substitution. The source defines `残差` (residual); `残渣` means residue and is misleading here. Record local suggestions without applying them or changing `4 mV`.
- **Typesetting review:** Report spelling, acronym consistency, and the supplied TeX warning as separate issues. The warning identifies a source location to inspect; it is not a local rendering result. With no render, mark overflow **unverified**, not confirmed or resolved.

For a candidate, use the [located copyedit review](references-2.md#located-copyedit-review) worklist and run its verifier once for each protected span. For diagnosis only, mark suggestions `pending` and use an exact copy of the source as the candidate. `author-decisions-pending` is expected; a span mismatch or any unapproved candidate change is a separate failure. The verifier checks the declared byte ranges and candidate, not whether the suggested term is correct or whether a box overflows. The suggested action for a warning is inspection, not a source replacement.

```json
{
  "consolidation": {
    "source": "Résumé\nThe revised schedule made a difference. The change was noticeable. The pilot log showed a shorter setup time only for trained operators [@local:pilot].\n",
    "sourceSha256": "3eafb1ec32aec590b9a2dfbda22292d957f089a13c1c1abeaf963e4f31ba59a3",
    "basis": {
      "start": 76,
      "end": 160,
      "before": "The pilot log showed a shorter setup time only for trained operators [@local:pilot]."
    },
    "edits": [
      {
        "id": "consolidate",
        "start": 9,
        "end": 117,
        "before": "The revised schedule made a difference. The change was noticeable. The pilot log showed a shorter setup time",
        "after": "The pilot log recorded a shorter setup time",
        "decision": "approved"
      },
      {
        "id": "drop-qualification",
        "start": 117,
        "end": 144,
        "before": " only for trained operators",
        "after": "",
        "decision": "declined",
        "reason": "The draft supports the result only for trained operators; deletion broadens the population."
      }
    ]
  },
  "wayfinding": {
    "source": "结果\n下面说说这件事。\n### 误差汇总\n稳态误差（steady-state error）列于表中。\n### 计算方法\n计算见式 \\eqref{eq:steady} [@local:bench]。\n\\begin{equation}\ne = y - r\n\\label{eq:steady}\n\\end{equation}\n",
    "sourceSha256": "6d71a3d4b3991221ada8e88edf4f2ca473fe84a2225698676577eafced59c6cd",
    "edit": {
      "id": "section-roadmap",
      "start": 7,
      "end": 31,
      "before": "下面说说这件事。",
      "after": "本节先汇总误差，再说明计算方法。",
      "decision": "approved"
    },
    "protected": [
      {
        "start": 49,
        "end": 85,
        "before": "稳态误差（steady-state error）"
      },
      {
        "start": 131,
        "end": 148,
        "before": "\\eqref{eq:steady}"
      },
      {
        "start": 149,
        "end": 163,
        "before": "[@local:bench]"
      },
      {
        "start": 194,
        "end": 211,
        "before": "\\label{eq:steady}"
      }
    ]
  },
  "bilingual": {
    "source": "校对\nThe sensor recored the reading. 残差是观测值减去预测值；本次残渣为 4 mV [@local:bench]。\n",
    "sourceSha256": "859b4efd64a2b51ce2b6029730058c45a899cbe6fa7f1b32bf211d3725711f3d",
    "diagnostics": [
      {
        "id": "spelling",
        "start": 18,
        "end": 25,
        "before": "recored",
        "after": "recorded"
      },
      {
        "id": "misleading-substitution",
        "start": 81,
        "end": 87,
        "before": "残渣",
        "after": "残差"
      }
    ],
    "protected": {
      "start": 91,
      "end": 95,
      "before": "4 mV"
    }
  },
  "typesetting": {
    "source": "Résumé\nBench timing index (BTI) summarizes each run.\nThe diffrence was logged beside the bench timing index (BIT).\n\\texttt{SAMPLE-RUN-WITH-A-LONG-LABEL}\n",
    "sourceSha256": "d05ff25fcb1c33de13cde80b24b8100cba692337179b77c9a872e6c90124fbf7",
    "render": "not-run",
    "diagnostics": [
      {
        "id": "spelling",
        "start": 59,
        "end": 68,
        "before": "diffrence",
        "after": "difference"
      },
      {
        "id": "acronym-consistency",
        "start": 111,
        "end": 114,
        "before": "BIT",
        "after": "BTI"
      },
      {
        "id": "overfull-box",
        "start": 117,
        "end": 154,
        "before": "\\texttt{SAMPLE-RUN-WITH-A-LONG-LABEL}",
        "suppliedWarning": "Overfull \\hbox (12.0pt too wide) in paragraph at lines 4--4",
        "status": "unverified"
      }
    ]
  }
}
```

<a id="derivative-and-methods-provenance"></a>

## Check held manuscript derivatives and Methods provenance

Run `node --test test/research-manuscript-drafting/scripts/check-derivative-and-methods-provenance.test.mjs` from the repository root. The Node test uses fictional clock and tile examples with no external dependencies. It calls the read-only functions in `skills/research-manuscript-drafting/scripts/check-derivative-and-methods-provenance.mjs` with in-memory inputs. Nothing is compiled, executed from a snapshot, sent or published.

### Prepare a derivative fidelity record

1. Freeze a result with `revision`, `population`, signed `effect`, `comparator`, `limitation`, and numeric `lower` and `upper` bounds. Use consistent units before declaring numbers (seconds in the replay). Prepare two drafts with distinct `id`s, `locale` (`null` for the audience exercise), `prose`, and `facts` containing the same six result fields. Record absent fields as `null`, not as statements recovered from the source. Transcribe each draft independently; copying the source fields without inspecting the draft defeats the check.
2. Use `reviewDerivatives(source, drafts)` to compare the declarations to the frozen fields. It returns the held copy, expected and observed values for each departure, and the status of an optional `review` record on each draft. `sourcePin` and `draftPin` hash the ordered JSON encodings of the supported fields and identifiers (the latter also includes the prose). Record a review's `sourceSha256` and `draftSha256` against the prior version. A change to either pin makes that draft's record stale; a changed source pin invalidates both. A matching record never clears a finding or lifts the hold.
3. For one `en` and one `zh` unstructured abstract, use `reviewAbstracts(source, drafts, limits, files)`. Set a positive cap for each locale. The replay counts English word tokens (letters or numbers with optional internal apostrophes, hyphens or decimal points) and Chinese Han code points. It flags internal line breaks or zero counted tokens; it does not infer structure from prose. These are example counting rules, not venue defaults.
4. Supply `files.editable` and `files.pdf` as nonempty byte buffers. A prior `files.record` pins `sourceSha256`, `editableSha256`, `pdfSha256` and `abstractPins` (`en` and `zh`). Missing and stale records are distinct. If separately supplied, `files.submission` with an `id` and the matching `packageSha256` links the held local selection to both current abstract pins only when the file record is current and neither abstract has field or locale findings. The package pin hashes the source, editable, PDF, English and Chinese pins in that order. A selection is not an approval; the draft review status remains separate.

The comparison is over declared fields, not an automatic translation or claim extractor. The frozen fixture scopes the population to enrolled ages 20–29; do not infer that the result applies to all adults. Human checks of meaning, units, layout and venue compliance on the actual artifacts remain open. The PDF inputs are deliberate byte surrogates; hash agreement does not demonstrate file format validity, rendering, review or submission.

### Prepare a two-module Methods crosswalk

Supply `reviewMethods(snapshot, plan)` with a snapshot `revision` and a `files` map of names to byte buffers. The plan lists two `modules` in pipeline order. For each, record a distinct `id`, localized `prose`, the exact code `symbol`, a `bottleneck`, a research `question`, a `rationale`, and `rationaleStatus` (`untested` or `not-stated`, meaning no evaluation status is asserted). Include an `anchor` with `revision`, `file`, the whole-file `sha256`, one-based `line`, and the exact line `excerpt` without its terminator. To challenge a claimed implementation change, supply the particular `difference.expectedLine` the claim calls for. A mismatch is a finding at that anchor, not a search of the rest of the revision. Keep identifiers literal even in localized prose.

Give `connection` as the `from` and `to` module IDs plus declared `output` and `input` interface strings. The check compares them literally; it does not type-check either module. Give `objective.expression` as a simple ASCII formula (no TeX, scientific notation or function-name exceptions) and `objective.definitions` as a string map keyed by identifier, including the left-hand symbol. Every distinct identifier needs a nonblank definition. Keep a missing definition separate from an interface mismatch. It blocks the objective, even with exact code traces. A definition check is not mathematical validation; the equation is not evaluated. Report any rationale not tested as such; a matching implementation line is not evidence of an advantage.

For nearby checks, use `node --test test/research-manuscript-drafting/scripts/check-held-audience-explanations.test.mjs test/research-manuscript-drafting/bilingual-claim-fidelity.test.mjs test/research-manuscript-drafting/manuscript-module-evidence.test.mjs`. Those replays cover bounded audience paraphrases, scoped bilingual copyedits and pinned notebook-module evidence with an unimplemented step. They do not stand in for the derivative package or Methods declaration checks above.

<a id="draft-preflight-and-outreach"></a>

## Drafting preflight and outreach handoff

Use these checks on local working records before asking for draft or editorial approval. The replay uses fictional records only. It does not appraise evidence, search outside the supplied catalog, compile LaTeX, edit front matter, measure reader comprehension, or clear publication.

### Evidence and manuscript preflight

- **Paired title brief.** Pin the exact held catalog and run the same query across the whole catalog. Report a matched source and mark its candidates `grounded`. If a complete replay returns no match, mark the candidates `brainstorming`; a missing or changed catalog is `unresolved`, not empty. For each pair, check topic, setting and scope in both languages; do not add findings to the title.
- **Review outline.** Start with the appraised, located passages from the existing review-outline and narrative-evidence coverage checks. Use abstract-only entries to document reading coverage, not to support an uninspected mechanism. List blocked claims with their owners. Word any gap as a specific limitation of the held material and carry its locator forward; do not claim the whole literature lacks evidence.
- **Section and figure plan.** Use the existing page plan for the frozen manuscript, claim and evidence pins. For this venue, reserve up to eight of 24 quarter-pages for figures and keep those figures separate from the prose allocations when adding the total. Check each section against its declared allotment even if the total fits. Map each planned figure to an adjudicated claim and its supporting locator; do not draft an unresolved figure or silently drop it.
- **Abstract preview.** Read only the submitted abstract field. Distinguish replacement of a declared placeholder from refinement of existing prose. Check the venue cap, the reviewed primary interval, and the disputed secondary wording separately. Propose wording from the reviewed result that retains the null finding and its interval. The replay uses a whitespace word count for this toy venue and exact reviewed phrases, not a semantic overstatement detector or a front-matter parser. Never write back without exact-revision approval.
- **Fragment merge.** Inventory all active, literal labels in the included fragments with exact file and line positions. The helper takes that inventory, not arbitrary TeX; macro expansion, dynamic includes and compilation are outside its scope. List all locations of a collision as a compile blocker. Keep proposed compression in a separate, nonblocking list and report compilation as `not-run`.
- **Venue profile.** Preserve the permitted extraction scope, exact exemplar revisions, heading boundaries and citation-key counts with their counting denominator. Infer only style guidance. Apply a recorded rule to whole local content blocks and check that claims, values and citation keys are unchanged. On a venue change or a changed exemplar, mark the old profile stale and seek a new scoped record. Keep any outline dissent visible pending actual reviewer input.

### Outreach and release handoff

Build on the existing held-result handoff rather than replacing its audience-fidelity checks. Freeze the result ledger, including the comparison, sample, uncertainty and locator. Map each draft claim and audience question to that ledger. For a question with no supported answer, leave the row open. Keep the audience's question and any needed plain-language definition in the draft, and carry the same evidence limits to the technical version. The local checker uses explicitly reviewed headline dispositions and literal scope/uncertainty strings; it does not judge arbitrary prose or infer consent. For differing observations, name and locate each record, retain its setting, and state that the observations alone do not explain the difference.

Record proposed quotes apart from drafts. Withhold universal or causal headlines and unsigned quotes. For a reused figure, record its exact revision, source locator, proposed alt text and permission status. Keep missing reporting items and an unchecked embargo visible. Pin audience, draft, visual and evidence together for owner review. A change to any of those inputs reopens that review. Review fingerprints are not approvals to distribute; obtain actual scope-specific permission, editorial clearance, and any required human comprehension evidence separately. The replay never sends or releases a draft.

From the checkout root:

```sh
node --test test/research-manuscript-drafting/scripts/check-draft-preflight-and-outreach.test.mjs
```

<a id="editorial-and-results-readiness"></a>

## Local manuscript handoff checks

Use these checks on structured review records before drafting or accepting Results. The acceptance fixture uses only fictional route-board rehearsals and supplied declarations. It does not check scientific support, estimate privacy risk, authenticate decisions, evaluate real readers, or send or publish drafts.

### Editorial profile

Separate permission to examine an exemplar, confirmation of a scoped preference, and approval to apply a draft edit. Pin the profile and the draft separately. A required notation violation or unexplained novice term is different from optional rhythm advice. Record the disposition against both pins; even `accept` does not mean the text was edited. Review each register on its own terms. Do not use style diagnostics as evidence of authorship or identity.

For the structured learning exercise, assign each exemplar an ID, genre, excerpt, and explicitly observed style fragments. A permit pins that record and names either `derive` or `review`. An unpermitted or stale sample has no influence. Propose a scoped preference only if at least two distinct permitted derivation records support it and no competing observation also reaches that threshold. Keep exact supporting fragments and pins with each proposal. Review held-out records independently, reporting drift or missing observations without promoting a proposal or revising it from the held-out input. Pins here hash UTF-8 `JSON.stringify` output; changing a field or its order requires a new pin.

Reuse the existing two-exemplar, genre-conflict, and frozen editorial gate replays. They keep report and outreach abbreviation rules distinct, take the effect and caveat from the held result rather than the exemplars, and reject uncertainty or disclosure changes even when the register revision is approved.

### Outreach

If a reviewer records unresolved identification risk, the public-use decision is missing, or the fictional facts have not been marked redacted, withhold draft preparation. Do not copy the detail that triggered the hold. The helper consumes these states; it does not make the privacy or authorization determination. With the fictional prerequisites recorded, prepare separate local takes: planners get a possible next evaluation, clinicians get a reminder that the comparison is not individual advice. Carry the same comparison, sample restriction, uncertainty, and noncausal interpretation in both. Do not bring candidate headlines or quotes into the local drafts. The existing held two-audience replay checks changes to the drafts themselves, including a causal headline or unapproved quote. A reader-understanding check remains open without actual reader evidence.

### Subsection evidence readiness

Seed each subsection's binding rows from notes keyed by subsection and evidence slot. Count distinct sources with current matching locators, not repeated citations. A single-source exception names the exact subsection, slot, source, recorded decision, and reason. On reseed, keep reviewed rows unchanged but recheck them against the current notes. Send coverage shortfalls with available unbound sources to mapping; send shortfalls with no additional extracted source to extraction. Required gaps block their own subsection only. Optional gaps remain warnings. This prewrite check does not replace the existing manuscript plan's claim and source-span checks or validate the substance of support.

### Comparative Results

Start with a held Methods identity and the complete run roster. Order Results as primary, supporting, validation, then sensitivity; do not promote a more favorable sensitivity estimate. Bind each row by run ID to its locator, interval, method, experiment family, unit and origin. Show whether each comparison is absolute (`estimate - baseline`, in the result's unit) or relative (`100 × (estimate - baseline) / baseline`, in percent). This toy checker expects exact integer deltas, not a publication rounding policy. Identify independent reproduction separately from original results in the caption. Preserve the observational qualification and tie each sensitivity row to the assumption it probes. A matching figure alone does not establish provenance.

### Checkout tests

From the checkout root, run the shared fixture and its reused local suites:

```sh
node --test test/research-manuscript-drafting/editorial-and-results-readiness.test.mjs test/research-manuscript-drafting/scripts/check-editorial-preference-replay.test.mjs test/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.test.mjs test/research-manuscript-drafting/assets/two-audience-result-handoff.test.mjs
```

Leave the two-audience suite's optional Pandoc variables unset for the offline text replay. The checks return findings and handoff records only; they do not apply edits or authorize release.

<a id="editorial-preference-replay"></a>

## Review an author’s editorial profile

Treat a profile as a set of scoped preferences, not evidence for the manuscript. Keep three decisions separate: permission to use an exemplar, confirmation of a preference, and approval of a manuscript edit. None of them lifts a frozen uncertainty or disclosure requirement.

1. Record the permitted exemplar IDs and SHA-256 hashes of their exact text. Quote the permitted example and a neutral contrast next to the proposed preference. In the fictional case, “Record the interval in seconds.” supports a technical Methods register; “Write down how long it took.” is the contrast. Leave the unapproved third sample out. Ask the author to confirm the exact proposal, including its section and source links. Apply nothing if the decision is missing, declined, or pinned to a different proposal.
2. Use the approved register in Methods. Flag the Results opener “A stunning triumph for the rehearsal!” separately as drift; a Methods preference does not authorize it. Reject the suggestion to replace “The rehearsal suggests a shorter wait; the effect remains uncertain.” with “The rehearsal proved a shorter wait.” Review protected clauses independently of style approval, using the [uncertainty and disclosure gate](#editorial-profile-uncertainty-gate).
3. Compare located before/after snippets across draft pairs. Here, two distinct Methods pairs change “do the reset” to “reset the board,” so propose that scoped change. A single Results edit does not earn a preference. Do not change the reviewed drafts or activate the update while it is awaiting confirmation.
4. Use “board reset time” in both genres. The authorized report exemplar introduces “BRT” on first use; the authorized outreach exemplar spells it out without the abbreviation. Keep these preferences scoped. Take the comparison and caveat only from the held result, not from either exemplar.

**Report:** Board reset time (BRT) was 2 seconds shorter with the blue layout than with the gray layout. The difference may not recur; this was one fictional rehearsal.

**Outreach:** Board reset time was 2 seconds shorter with the blue layout than with the gray layout. The difference may not recur; this was one fictional rehearsal.

### Replay the fictional case

From this skill’s `assets` directory, run `node ../scripts/check-editorial-preference-replay.mjs` with no arguments. It reports the quoted proposal before and after fixture confirmation, a Results drift finding and rejected uncertainty change, a pending update, and the two genre renderings. This local replay uses built-in Node.js modules and literal toy text. It does not read manuscripts, interpret free-form prose, authenticate author decisions, or obtain real consent. Exemplar pins hash the exact UTF-8 text; decision pins hash the UTF-8 `JSON.stringify` output for the exact proposal as emitted, without a trailing newline.

#### Scoped derivation and held-out review

Keep exemplar access, preference confirmation and permission to apply an edit separate. Pin each exemplar ID, genre, excerpt and observed fragments; a permit of that exact record names `derive` or `review`. Stale or unpermitted inputs have no influence. In the [structured replay](#editorial-profile), propose a scoped preference only when at least two distinct permitted derivation records support it and no competing observation also reaches that threshold. Retain exact fragments and UTF-8 JSON pins; a field or field-order change requires a new pin. Treat held-out review independently: report missing observations or drift without teaching the profile from held-out material. Assess each register on its own terms. A missing required notation or unexplained novice term differs from optional rhythm advice. Bind each disposition to profile and draft; even `accept` does not apply an edit. Do not infer authorship or identity.

In the [survey snapshot example](references-2.md#preserve-provenance-and-separate-it-from-interpretation), count distinct permitted documents, not mentions. Retain each observed section, line and source digest: scope precedes cataloging in two of three; a comparison table occurs in one. “Consider stating scope first” is advice, not another observation. Use the separate [uncertainty and disclosure gate](#editorial-profile-uncertainty-gate) for changes that affect the held result.

<a id="editorial-profile-uncertainty-gate"></a>

## Keep uncertainty and disclosure in an outreach tone brief

An author can approve a more direct opening without approving a stronger evidentiary claim. Keep preferences about register separate from requirements about what readers must be told.

1. Name the audience and purpose. For each exemplar, record permission for its exact local revision. Link each proposed style rule to the permitted exemplar’s ID and SHA-256; leave unapproved or changed exemplars out. Treat proposed rules as suggestions, not facts, evidence, or approved wording.
2. Record the uncertainty and disclosure as separate, nonempty clauses in the original brief. Pin the brief and keep the author’s approval for that digest. Do not use a later preference to relax those requirements.
3. For a register change, keep the original and make a successor with its own digest, parent digest, and author decision. Compare uncertainty and disclosure directly against the original, even if the author approved the successor. Block changes to either clause and keep the original brief intact. Separately read the rest of the wording for new claims or contradictions; in a real brief, an unchanged caveat cannot undo a misleading headline.

### Fictional case

Two local exemplars suggest leading with a finding and explaining terms plainly. A third, which advocates presenting preliminary findings as definitive, has no permission and yields no proposal. The approved revision changes “A first look at the route-board rehearsal.” to “What the route-board rehearsal found.” It retains both “The rehearsal suggests a shorter wait; the effect remains uncertain.” and “This was a fictional rehearsal, not a field trial.” Replacing the first clause with a claim of proof or dropping the second blocks the revision even when its approval is current.

Replay the bundled case with Node.js:

```sh
node ../scripts/check-editorial-profile-uncertainty-gate.mjs
```

Run that command from this skill’s `assets` directory. It accepts no input files. It reports two source-linked proposals, one exclusion, and an accepted version 2 with no findings. Exemplar pins hash the exact UTF-8 text. Brief pins hash the UTF-8 JSON array, without a trailing newline, of `[id, version, previousSha256, audience, registerOpening, uncertainty, disclosure]` in that order. Only the two exact fixture openings are in scope; the checker does not decide whether arbitrary prose is register-only, verify research claims, or authenticate permissions or approvals.

### Versioned venue order preview

Keep the uncertainty and disclosure check above independent of an order preview. From permission-filtered `proposedRules`, retain conflicting candidates and each rule's exact excerpt locator and digest. Bind the profile to the venue and guidance revision. Record acceptance of one rule against the exact profile and draft pins for `previewVenueOrder`; the replay hashes UTF-8 JSON serialization. Change only the order of named whole paragraph IDs (for example, `finding > setting > limit`), compare their exact payloads, and review whether context changes apparent certainty or detaches a limitation. A changed profile or draft invalidates the selection. Keep the original; a declared preview acceptance is neither authentication nor edit approval.

The [scope and counts adapter](#evidence-and-manuscript-preflight) adds permitted extraction scope, exemplar revisions, heading boundaries and citation-key counts with their denominator. Use those observations for style only, not evidence or permission. A venue, guidance or exemplar revision change needs a new scoped record. Keep outline dissent open. See the [ordering example](references-2.md#venue-style-evidence-readiness-and-substantive-review).

<a id="evidence-linked-abstract-replay"></a>

## Evidence-linked abstract review

Freeze the Methods and Experiments text and confirm permission to draft from that revision. Write down the venue’s ordered headings, cap, and counting rule before cutting prose. Choose the primary result from the exact experiment, including its denominator, effect unit, and scope. Keep the locator in a separate review record, not in the citation-free abstract. Check other claims against their own source passages; a matching number does not establish a matching claim.

### Replay a fictional paper

From the repository root, run `node skills/research-manuscript-drafting/scripts/check-evidence-linked-abstract-replay.mjs --replay`. This read-only replay uses only the paper below. Its report pairs the rendered abstracts with their actual body-word counts, open findings, and source locators. The digest is SHA-256 over the source record serialized as compact UTF-8 JSON. A locator identifies one exact passage within that revision.

- **Full paper:** extract the required passages into five headings under a 250-word cap. Keep the denominator and the qualification verbatim.
- **Conference Call A:** start with the expanded draft, then cut optional whole passages until it meets the 180-word cap. Never cut the required primary result. **Call B** asks for different headings and a 120-word cap; use its own profile with the same source result.
- **Chinese call:** use the parallel Chinese source passages and a 200-word cap. Count word-like segments with Node’s `Intl.Segmenter('zh', { granularity: 'word' })`; this is the fictional call’s rule, not a conversion from characters or a general venue default. English profiles count whitespace-separated body words. Headings and the locator report are excluded in every profile.

This is a literal extractive review, not a verifier for free-form prose, translation equivalence, or scientific validity. A human must review any paraphrase or unverified claim. Passing format does not override a changed result passage. The fictional fixture grants no approval for a real draft.

### Fixed source record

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

### Annotated slot review

Use this route for a frozen, already written abstract, not for literal extraction from a paper. Record the venue rule locator, cap and required headings. Annotate each result slot with its one-based line and exact abstract quote, expected and reported result IDs and locators, and the force of any secondary assertion. Reannotate changed text before replaying it.

In the [tray example](#abstract-check-venue-fit-separately-from-fidelity), the toy whitespace cap includes headings (single-word `Heading:` lines). The 156-versus-150 count, missing primary interval and conclusive wording for an inconclusive secondary finding are independent findings. A blue-tray estimate in an all-tray slot is a subgroup mismatch; swapped roles do not become acceptable if the headings pass. Use the actual venue's rules outside the replay.

### Title and Abstract preflight

Pin the exact held title catalog and run the same query over the complete catalog. A match grounds candidates in the located source; a completed empty result permits brainstorming, not a novelty claim. Missing or changed inputs are unresolved, not empty. Review title pairs for design, topic, comparison, setting and scope in both languages; do not add findings. Derive index terms from that same bounded account.

For a [submitted Abstract field](#evidence-and-manuscript-preflight), distinguish replacing an explicit placeholder from refining existing prose. Check the toy whitespace cap, primary null and its interval, and disputed secondary wording separately. Do not write back without exact-revision approval. For the [localized replay's second JSON record](references-3.md#abstract), check format separately from the readiness of separately pinned Method and Experiments text, including literal required line excerpts. A current but unresolved component blocks. Its citation-free rule recognizes only fixture markers (`[@key]`, `[1]`, `\cite{key}`); the English and Spanish body counts exclude headings and title. Trim optional excerpts first; keep scope, units, primary result and uncertainty. If required evidence alone exceeds the cap, leave length open. None of these checks judge translation quality or semantic support.

### Held bilingual package

Use the [shared derivative method](#held-derivative-review) for fidelity. The [package replay](#prepare-a-derivative-fidelity-record) additionally checks one unstructured `en` and one `zh` abstract. Each has an independent positive cap: English counts word tokens (including allowed internal apostrophes, hyphens and decimal points), Chinese counts Han code points. An internal line break or zero counted units is a finding; these are fixture conventions, not venue rules.

Bind `files.record` to the exact source, nonempty editable bytes, PDF-surrogate bytes and both abstract pins. Distinguish missing from stale records. An optional `files.submission` ID names only a held local selection: its package digest binds source, editable, PDF surrogate, English and Chinese pins in that order, and resolves only if the file record is current and neither abstract has field or locale findings. Review status is separate. No PDF validity, layout, bilingual meaning, submission or authorization is demonstrated by matching bytes.

<a id="frozen-edit-preview"></a>

## Frozen edit preview

Use this local CLI to compare two edited UTF-8 copies against one frozen base, inspect competing proposals, and preview only edits you explicitly select. It never modifies the inputs or writes to a remote service. It does not infer edits, relocate stale anchors, authenticate collaborators, or parse TeX or Quarto.

### Prepare the inputs

Keep four regular files in a trusted local directory: the frozen base, the edited local copy, the edited collaborator copy, and a UTF-8 JSON proposal plan. Record the SHA-256 hex digest of each **exact file** at review time and keep the four pins separately in a trusted review record. Pass those retained pins to the CLI. Do not refresh a mismatched pin from the current file to bypass the check. Line endings, BOMs, and JSON whitespace count toward the pins. Use a plan without a BOM.

In the plan, label each proposal `local` or `collaborator`. Give it a unique ID, a nonempty half-open `[start, end)` range of **zero-based UTF-8 byte offsets into the base**, the exact text `before`, and its replacement `after`. Offsets must be nonnegative safe integers written as integer tokens. IDs use up to 64 ASCII letters, digits, dots, underscores, or hyphens and start with a letter or digit. Duplicate JSON keys (including escaped spellings of the same key), duplicate IDs, extra fields, and empty or no-op anchors are rejected. Use `after: ""` for a deletion. To insert text into a nonempty base, replace adjacent anchor text with itself plus the new text; an insertion into an empty base is not supported.

For example, with base `moss slate` (no trailing newline), local copy `soft moss slate`, and collaborator copy `moss blue slate`:

```json
{
  "schemaVersion": 1,
  "proposals": [
    {"id":"soft-moss","origin":"local","start":0,"end":5,"before":"moss ","after":"soft moss "},
    {"id":"blue-slate","origin":"collaborator","start":5,"end":10,"before":"slate","after":"blue slate"}
  ]
}
```

An anchor that does not match at its stated offsets is reported as `unmatched`, even if the same text occurs elsewhere. For each origin, its matched proposals must be disjoint and must reconstruct the supplied edited copy byte for byte. Unmatched proposals do not contribute to reconstruction; a branch change left unexplained by the matched proposals blocks the preview. Cross-origin spans that intersect are reported as `overlaps`; adjacent spans are not overlaps.

### Inspect, then select

Run from the repository root with Node.js 22 or later. In this example, the four environment variables hold the independently retained lowercase SHA-256 pins:

```sh
script=skills/research-manuscript-drafting/scripts/check-frozen-edit-preview.mjs
node "$script" base.txt "$BASE_SHA" local.txt "$LOCAL_SHA" collaborator.txt "$COLLABORATOR_SHA" plan.json "$PLAN_SHA" --inspect

# If saving the preview, use fresh output names, never any of the input paths.
# Bash example; stdout is raw bytes, so avoid shells that re-encode native output.
(set -o noclobber; node "$script" base.txt "$BASE_SHA" local.txt "$LOCAL_SHA" collaborator.txt "$COLLABORATOR_SHA" plan.json "$PLAN_SHA" --preview soft-moss blue-slate > preview.txt)
```

`--inspect` writes a JSON report to stderr and nothing to stdout. `--preview` takes only the listed proposal IDs; no IDs explicitly previews an unchanged copy of the base. Leave both competitors unselected to keep the base span, or select one after review. If you select both, or select an unknown or unmatched ID, the entire selection is blocked: no draft bytes are written, even for otherwise valid selections. Duplicate selected IDs also block the preview. Overlaps and unmatched proposals remain visible even if they are not selected. A successful preview writes just the exact preview bytes to stdout; stderr holds the report and the preview SHA-256. Check the exit status: on failure the shell may still have created an empty output file.

Inputs and the combined preview are limited to 1 MiB each. The plan accepts at most 128 proposals and at most eight levels of JSON nesting. Paths must refer to trusted local storage; the checker does not establish whether a mounted filesystem or a parent directory resolves to remote storage.

<a id="frozen-manuscript-handoffs"></a>

## Check three manuscript handoffs against frozen evidence

From the repository root, run `node --test test/research-manuscript-drafting/scripts/check-frozen-manuscript-handoffs.test.mjs`. The replay uses fictional tray studies, venue rules, and reporting fields. It reads no external sources and does not edit manuscripts. Its checker exports three functions for the declared records below; it is not a manuscript parser or a standalone command.

Use `{ text, sha256 }` for pinned inputs; hash the exact UTF-8 text, including whitespace, before comparing revisions. A changed snapshot with the old digest is an input error. The digest binds bytes, not the accuracy or origin of the annotations.

### Abstract: check venue fit separately from fidelity

Supply the frozen abstract and result ledger, a venue cap and heading list with a rule locator, and annotated result slots. Each slot points to an exact quote on a one-based abstract line and names the expected and reported ledger IDs. Record the force of a secondary assertion in its annotation. The toy venue counts whitespace-delimited tokens, including headings, and uses single-word `Heading:` lines; an unstructured variant has no headings. Use the actual venue's rules before applying this convention outside the replay.

Return overflow and missing headings against the venue rules. For result findings, retain the exact quote, line, and expected and reported Results locators. The 156-word case under a 150-word cap reports three distinct problems: six words over, the missing primary interval from Table 1, and conclusive wording for the inconclusive secondary result in Table 2. The other variants exercise a blue-tray estimate in the all-tray slot and primary/secondary results swapped under a missing Methods heading. After correction, recount and remap the revised text; do not reuse annotations against changed wording.

### Review scaffold: build both outputs from one inclusion set

Supply a pinned package with one row per included study and role-specific texts, reporting field IDs, and source locators. Build the narrative count and table rows from that package, not from a count copied out of an earlier draft. The systematic scaffold places eligibility and appraised synthesis alongside an effect-and-appraisal table. The scoping scaffold places scope and evidence mapping alongside a concept-and-coverage table. The toy reporting fields accompany the respective sections; they are not a substitute for a venue or reporting standard.

Compare any carried-forward table's declared count and row count with the new narrative count. The corrected package has two included IDs; the old three-row table leaves the handoff not ready even though the newly built table has two rows. Identical section text after whitespace normalization also leaves it not ready; inspect overlaps in purpose manually when wording differs. The count check does not certify equal-count legacy tables. No PDF is rendered or checked.

### Introduction: keep novelty and contribution claims separate

Pin the paragraph plan, gap and objective annotations, in-scope comparisons, candidate narrower scope, located Results records, the frozen Abstract with its claim inventory, and citation-to-assertion mappings together. Check the universal gap against held near-neighbors of the same topic. The wide-tray comparison contradicts the universal gap; the proposed narrower gap names what the held comparisons do not cover, and the matching objective asks a question about narrow trays. A held comparison at the narrower scope blocks that proposal. No search was done, so do not turn this bounded absence into a claim of novelty.

Check each contribution against its mapped experiment and Abstract counterpart. A planned experiment cannot support a proven claim. For a completed contradictory result, give the Results row locator; if the declared Abstract inventory omits the contribution, also give the Abstract locator. For each supplied new reference, return the prior-work assertion it supports, the source locator, and the recorded reason. Send disagreements and missing evidence back to the owner rather than treating the proposed wording as accepted.

These checks replay declared roles, statuses, quotes, and scope mappings. They do not discover unannotated claims, infer semantic support from prose, perform independent human review, establish access or rights, or show publication readiness. Those observations remain open.

<a id="frozen-section-citation-coverage"></a>

## Frozen section citation coverage

Use this optional check before drafting from a frozen H3 plan. It reports which sections have declared direct support and current approval, which need verification or narrower wording, and which lack support. It never edits citation allocations, moves references, retrieves sources, or approves a revision itself.

### Inputs and invocation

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

### Reading the report

- `bind`, `verify-or-narrow`, and `block` describe the route based on in-scope evidence only. `draftClearance` is the gate for this check. Even a `bind` route is withheld without a current accepted review or if the section has a scope violation or a misaligned use.
- A held key outside the H3 allowlist is reported as `out-of-scope-key`; a key absent from the corpus is `unheld-key`. Neither counts as support. An accepted review of the revised bytes cannot override the scope rule. To clear, correct the allocation or explicitly change the scope and record a fresh review of the corrected plan with direct support.
- `unusedKeys` means no recorded occurrence anywhere, not merely no supporting occurrence. A misaligned or out-of-scope held key therefore is still used. Suggested keys are preview-only: they do not count as used or as support.
- Chapter rollups deduplicate in-scope support by key within each evidence class. A key may be direct for one claim and indirect for another; the two lists are not additive. `indirectOnly` means at least one indirect key and no direct key. The rollups describe declared evidence, not approval. Cross-H3 reuse lists all recorded locators for a reused held key, with its judgment and scope flag; repeats inside a single H3 alone do not trigger a reuse entry.

Exit `0` means every H3 cleared this check; exit `1` returns a JSON report with one or more blocked H3s; exit `2` rejects invalid inputs or pins without a report. Each file is bounded to 64 KiB and must be strict UTF-8 JSON without a BOM, duplicate members, extra fields, or more than eight levels of nesting. No result substitutes for source review or any other manuscript readiness gate.

<a id="held-audience-explanations"></a>

## Held methods explanations for two audiences

Use this local drafting exercise to check that two audience versions cite the same Methods passage and preserve what the procedure does **not** measure. Keep unsupported analogies in the findings, not in either explanation. The output is draft copy, not a review decision, an HTML preview, or permission to publish.

### Synthetic example

Hold this passage at revision `toy-card-methods:r1`, locator `Methods §1, paragraph 1`:

> The procedure sorts cards into groups and counts the cards in each group. It does not predict future counts.

- **Novice:** Put the cards into groups, then count how many are in each group. This does not tell you how many there will be next time. [toy-card-methods:r1, Methods §1, paragraph 1]
- **Specialist:** The procedure sorts cards and reports observed counts by group; it does not estimate future counts. [toy-card-methods:r1, Methods §1, paragraph 1]

A crystal-ball analogy that claims to tell how many cards will arrive tomorrow is flagged as `unsupported-analogy` for each audience to which it was proposed. Neither draft includes it. A tally analogy can appear only for the audience for which it was supplied, and only as the exact sentence `It is like tallying the contents of each sorted pile.`

### Replay locally

From the repository root:

```sh
node --test test/research-manuscript-drafting/scripts/check-held-audience-explanations.test.mjs
```

The `explainMethods` export in [`check-held-audience-explanations.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-drafting/scripts/check-held-audience-explanations.mjs) accepts `{ held, pin, audiences, analogies }`. `held` contains `revision`, `locator`, and `passage`. `pin` is the lowercase SHA-256 of the UTF-8 JSON encoding of `[revision, locator, passage]`. Supply both `novice` and `specialist` once each; `analogies` is an optional array of up to eight `{ audience, text }` proposals. The returned `explanations` carry the requested audience order and exact source metadata; the separate `findings` identify the audience and text of each withheld proposal.

The checker only handles the exact synthetic passage above and its `tiles` variant. It rejects a missing or stale pin and refuses to paraphrase unrecognized passages. The pin checks consistency with the supplied record, not its provenance. This exercise does not assess whether an arbitrary explanation or analogy is faithful. For a real manuscript, check the two drafts against the held Methods text before handing them off, and keep unresolved wording out of the handoff.

<a id="held-result-outreach-formats"></a>

## Adapt one held result for outreach

These are local drafts for a fictional scheduling exercise, not a real study or a release. The fixed paper excerpt below defines the endpoint for this exercise and uses the comparison in the held record from [the two-audience handoff](references-3.md#two-audience-result-handoff). Use the held record for the values and limits; don't treat the drafts as independent evidence.

For each format, keep the comparison, sample limit, and uncertainty together. Explain the endpoint in everyday words in the public copy. Report its body word count separately from the comprehension question, and ask that question without giving the reader the answer. Record why supporting detail was left off the slide. Keep an unapproved quote out of both headline and lead; its presence in a review record is not approval.

### Fixed toy paper excerpt

```json
{
  "id": "toy-scheduling-paper:r1",
  "resultId": "toy-token-delay:r1",
  "endpoint": "Seconds from when a job was ready until it began.",
  "scope": "Three toy runs only.",
  "uncertainty": "It is uncertain whether the difference would recur."
}
```

### Drafts and decisions

```json
{
  "paperId": "toy-scheduling-paper:r1",
  "publicSummary": {
    "wordCount": 120,
    "body": "In three toy runs only, the average wait was 2 seconds shorter when jobs were sent in groups. The comparison was with a fixed schedule. The wait here means the time from when a job was ready until it began. We do not know if the same difference would show up in other runs. These were practice runs, not a test of a system people rely on. The comparison looks only at the time before a job starts. It does not tell us how long the job itself takes. The finding is a reason to look again, not a reason to change how jobs are sent. The test used made up jobs to show how the two schedules were compared.",
    "question": "In your own words, when did the wait clock start and stop?"
  },
  "slide": {
    "caption": "In three toy runs only, the average wait was 2 seconds shorter with grouped jobs than with a fixed schedule. We do not know if the same difference would show up in other runs.",
    "omittedDetail": "The individual wait times for each run are left off the slide so the main comparison and its caveat can be read at a glance; the numbers remain in the held result."
  },
  "press": {
    "headline": "Shorter average wait with grouped jobs in three toy runs",
    "lead": "In three toy runs only, the average wait was 2 seconds shorter with grouped jobs than with a fixed schedule. We do not know if the same difference would show up in other runs.",
    "quoteReview": {
      "attribution": "Fictional scheduling lab",
      "proposedText": "We expect this to work everywhere.",
      "decision": "pending",
      "disposition": "omit from headline and lead"
    }
  }
}
```

Count body words as contiguous ASCII letters or digits for this example. The test's plain-language screen checks sentence length and avoids a short list of technical terms. A version that deletes the uncertainty sentence still passes that screen and falls under the length cap, but fails the separate evidence check. The screen is not a readability grade or a substitute for asking a reader. No reader response, quote approval, or release is recorded.

### Held derivative review

Freeze the authoritative result and its locator. Record revision, population, signed effect with unit, comparator, limitation and lower/upper uncertainty bounds. Independently transcribe those fields from each draft into its own `facts` record alongside `id`, `locale` and `prose`. Mark missing fields unknown rather than filling from the source. Keep expected and observed values distinct; identify the exact source line for a changed comparator, dropped caveat or strengthened claim. In the [two-draft replay](#prepare-a-derivative-fidelity-record), expanding enrolled ages 20–29 to all adults and dropping a caveat are independent failures. The [literal replay](references-2.md#manuscript-draft-and-handoff-checks) detects the seeded `associated with` to `caused` change; it is not an arbitrary meaning checker.

Bind review to the exact source and each draft, including its prose; a source change reopens both, while a draft change reopens that draft's review. Where review also covers audience or an exact visual, bind those inputs in the same record and reopen on change. A matching record cannot clear a finding or release a corrected draft. For locale caps and byte-surrogate selection, use the separate [bilingual package check](#held-bilingual-package).

Map each outreach question to a located finding or leave it open; retain the audience's question and needed definitions. For disagreeing observations, attribute each to its own record and setting without inventing an explanation. In the [public summary example](references-2.md#prepare-a-public-summary-without-overstating-the-result), carry the three-run scope and uncertainty about recurrence into the summary and caption plan; leave the causal question unanswered. A changed visual reopens review even if the text still matches.

In the [release worklist](#outreach-and-release-handoff), review headlines for causal or universal wording and keep unsigned quotes outside drafts. For a reused figure record exact revision, source locator, proposed alt text and permission; hold missing reporting items and unchecked embargo separately. Actual audience-understanding evidence, editorial clearance and scope-specific distribution permission are separate observations. No send, approval or export follows from these local checks.
