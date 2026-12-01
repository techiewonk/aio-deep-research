# Skill readiness replay

Use this companion to `research-skill-evaluation` to review a fictional bundle, a typed prompt-stage record, or a caller/helper handoff before requesting a matched behavioral trial. The checker accepts supplied records only. It does not unpack archives, read paths named in manifests, invoke helpers, or run a prompt or model. A modeled pass is not evidence of native activation, human review, consent, performance, or release clearance.

## Review a bundle

1. Supply the revision, toy `SKILL.md` text, and an array of archive member names. The existing readiness check validates path syntax, the header, and bare relative links. This replay separately requires `SKILL.md` in the manifest. Pass `unreadableResources` as the list of required resources recorded as present but unreadable; a confirmed unresolved reference is a failure, not an incomplete check. A report can contain both findings. A valid manifest by itself is not a complete inspection.
2. Supply the declared trigger (`bounded` or `catch-all`) and workflow `steps`, each with an ID and an `outcomeField` (or `null` if no field can be checked). The frozen `readiness-static-v1` rubric counts passes across six criteria. Repairs are ranked by fixed priority: archive paths, mandatory file, metadata, references, observable outcomes, then trigger scope. The last two are advisories; they remain distinct even on valid packaging. This is a static rubric over declared fields, not trigger telemetry or a general Markdown/archive parser.
3. Pass per-fixture `checks`. A `comparison` carries expected and actual toy values and a `severe` flag. An `unavailable`, `timeout`, or `skipped` record carries a reason. No checks means `untested`. Packaging, static findings, behavioral outcomes, and an optional supplied aggregate score are reported separately. No aggregate score overrides an unresolved finding or a non-pass. `review-ready` only means the recorded toy gate is clear.
4. Recheck by passing the prior and changed static snapshots to `recheckReadiness`. It requires both a new revision label and changed static inputs, records the prior digest, and applies the same rubric to the new snapshot. Do not carry the old behavioral result forward as if it covered the new revision.

## Check a typed stage and its split

`typedPromptReplay` takes a supplied optimizer revision, candidate text, tuning cases, held-out cases, and one intermediate value. Case records use an ID and exact fixture text. A repeated ID or identical fixture bytes under an alias invalidate the split. This does not detect paraphrases or exposure omitted from the record. The selection stage must emit exactly an item ID and a nonnegative integer count; malformed values never reach the local renderer. A valid split and render mean `ready-for-scoring`, not that scoring or tuning was run.

## Check caller continuation

`guidanceReplay` keeps declared helper activation and return separate from the caller's final artifact. Match the entire structured table and link the final summary to the expected revision and pinned source value. In the inline case, also require a decrease in the maximum words per sentence, the toy readability measure. Facts in this fixture live in the structured table and summary; the prose check does not grade factual claims. In the forked case, record the helper's suggestion separately: even a returned suggestion cannot stand in for the caller artifact. The shared fixture also reuses the existing composition check for a disabled optional reviewer and a missing required ledger.

## Checkout replay

From the checkout root, run the shared fictional fixture:

```sh
node --test test/research-skill-evaluation/scripts/check-readiness-rubric-and-composition-replay.test.mjs
```
