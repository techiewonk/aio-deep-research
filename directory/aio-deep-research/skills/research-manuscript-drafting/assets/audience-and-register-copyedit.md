# Audience and register copyedit

Use this pass to make a passage easier for a named audience to read without silently changing what it says. Preview a separate candidate; do not overwrite the source.

## Review rubric

1. Name the audience, the passage's purpose, its language, and any requested register. At first use, mark terms that readers need to understand the point. Keep the technical term and add an author-confirmed gloss outside any quotation. If a term is not essential, consider leaving it in the technical notes, but only if its omission does not change the reported result or scope.
2. Record the comparison, amount and unit, uncertainty (including hedges, negation and bounds), study limits, and the citation with its claim. Also mark any exact domain idiom or quotation that needs to survive. Read the candidate against those anchors; retaining a number or citekey alone is not enough.
3. Preview each replacement with its exact `before` and `after` text, zero-based half-open UTF-8 source byte range, and reviewer decision and reason. Compare retained text at its candidate range as well; earlier edits can shift it. Mark ambiguous glosses or claim changes for review rather than guessing. Only `approved` edits enter the candidate; `declined` and `pending` edits stay out.
4. Pin source and candidate bytes separately with SHA-256. Review the worklist for those pins and record its own SHA-256. Use the existing verifier to check the approved reconstruction and selected literal tokens. It can lock one declared `protectedSpan` per run; repeat against the same source and candidate pins for additional spans. Refresh decisions when bytes change.

## Synthetic examples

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

## Run from the checkout root

```sh
node --test test/research-manuscript-drafting/audience-and-register-copyedit.test.mjs
node skills/research-manuscript-drafting/scripts/verify-copyedit.mjs SOURCE CANDIDATE WORKLIST
```

A clean report means the candidate matches the declared approved edits and the verifier's literal checks. It does not choose definitions, detect language or authorship, score readability or scientific quality, verify citation support, independently decide whether the claim survived, or authenticate the reviewer.
