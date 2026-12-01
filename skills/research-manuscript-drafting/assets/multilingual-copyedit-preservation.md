# Multilingual copyedit preservation

Use a scoped copyedit when adjusting register, transitions, spacing, or phrasing. Keep the claim and its supporting citation together. If a technical term is ambiguous, leave it unchanged and ask the author what it means.

1. Pin the original and proposed manuscript bytes separately. Record each proposed replacement and its original UTF-8 byte range (`start` inclusive, `end` exclusive). Show the corresponding candidate range when comparing spans; a shorter edit can shift later text.
2. Review the wording next to its claim. Keep sample definitions, polarity, estimates and units, names, quotations, math, and qualifications intact. Compare each citation with the clause it supports, not just with a list of keys.
3. Apply approved edits only. Record ambiguous changes as `pending` and rejected changes as `declined`; keep both out of the candidate. Use `protectedSpan` to lock one exact source occurrence per worklist. Review each independently when locking multiple spans in separate checks. A substantive proposal is not a wording-only edit; it needs current claim support before it can pass the scope check.

## Worked examples

The passages, estimates, and citekeys below are synthetic; they are not evidence or references to look up.

| Case | Proposed copyedit | What to compare or hold |
| --- | --- | --- |
| Korean register | `기록했어요` → `기록했다` | Keep `모래빛 연구소`, `“예비 관찰”`, `1.4초`, and `개선을 시사할 수 있다`. The example challenges each span with its own attempted replacement and requires a located protected-span finding. |
| Chinese topic transition | `关于这方面的另一个方面，` → `就等待时间而言，` | Compare the sample sentence `样本仅纳入连续两轮均完成记录的门店。` at `[23, 77)` in both versions. The waiting-time sentence is at `[78, 161)` before and `[78, 149)` after in the test document. Both versions retain `未观察到平均等待时间缩短 0.8 秒。` exactly, including the negation and magnitude. |
| Mixed-script spacing | `使用Bayes模型` → `使用 Bayes 模型` | Compare `$r=x/y$` and `[@Toy-Model:V2]` exactly. Flag `效应` for the author rather than silently changing it to `比率效应`. |
| English and Chinese phrasing | Remove `It is worth noting that` and `值得注意的是，`. | Keep `may reflect` and `可能与新排班有关`, with the original citations still attached to those clauses. The following uncited limitation stays separate and unchanged in both paragraphs. |
| Provisional conclusion | Simplify `从记录情况来看，` to `记录显示，` at `[23, 47)`. | Decline `差异由排班造成` at the proposed replacement's source range `[74, 116)`: it asserts causation instead of reporting a provisional association that still needs review. |

## Run locally

From the repository root, with the project's Node version:

```sh
node --test test/research-manuscript-drafting/multilingual-copyedit-preservation.test.mjs test/research-manuscript-drafting/bilingual-claim-fidelity.test.mjs test/research-manuscript-drafting/copyedit-claim-scope.test.mjs
```

The shared bilingual fixture accepts grammar-only changes and reports independently reviewed hedge, unit, and citation regressions at their exact source byte ranges. For prepared records of your own, run:

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-claim-scope.mjs SOURCE CANDIDATE WORKLIST SCOPE
```

The checker verifies declared edits, selected tokens, scope, and review records. It does not choose edits, discover ambiguous terms or protected spans, infer citation scope or claim strength, or authenticate the reviewer. Inspect the located proposals before approving them. In particular, the summary for pending author decisions does not include a location; use the pending row's byte range in the pinned worklist.
