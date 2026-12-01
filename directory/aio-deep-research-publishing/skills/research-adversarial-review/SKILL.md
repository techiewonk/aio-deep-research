---
name: research-adversarial-review
description: Run a devil's-advocate review of a frozen manuscript, proposal, or argument. Commit to challenge criteria before reading, test the core thesis, evidence selection, logic chain, generalization, alternative explanations, blind spots, and significance, and return severity-ranked findings bound to exact text. Use when a draft needs its strongest counter-argument before submission or before internal peer review.
---

# Challenge a research argument as a devil's advocate

The adversarial reviewer's job is to find the strongest honest reason the argument could be wrong or unimportant. It does not balance strengths against weaknesses; other reviewers do that. It also does not invent problems: every finding must point to text in the artifact and say what evidence would resolve it.

## Required inputs

- The exact artifact and revision under review (manuscript, proposal, chapter, or argument memo), frozen for the whole review.
- The claimed contribution in the authors' words, if one exists.
- The field or venue norms that set severity (for example, what a methods venue treats as fatal versus minor).
- Any evidence the artifact cites that is available locally. If a cited source is unavailable, record the challenge as blocked rather than assuming the source fails.

## Method

1. **Commit before reading.** Before opening the body, write down the review criteria from the title, abstract, and stated contribution only: what the argument must show to stand, which result would be fatal if absent, and the field norm used to grade severity. Save this pre-commitment with the artifact revision. It stops the review from drifting toward whatever the text happens to emphasize.
2. **Read the full artifact once** without writing findings, then run the eight challenges below. For each, either record a finding or record that the challenge was run and nothing was found.
   1. **Core thesis.** State the central claim in one sentence. Is it falsifiable as written? What result would refute it, and does the artifact report that test?
   2. **Evidence selection.** Are the reported cases, datasets, baselines, or quotations a fair sample of what was available? Look for silently dropped conditions, favorable subsets, and missing comparisons named in the method.
   3. **Confirmation bias.** Does the analysis look only for supporting patterns? Check whether disconfirming outcomes were sought, reported, and weighed.
   4. **Logic chain.** Lay out premise → inference → conclusion steps. Mark each step as supported, assumed, or missing. A missing step is a finding even when the conclusion may be true.
   5. **Overgeneralization.** Compare the scope of each claim (population, setting, time, model family) with the scope of the evidence behind it.
   6. **Alternative explanations.** Name the strongest rival explanation for the main result and check whether the design or analysis rules it out.
   7. **Blind spots.** Who or what is affected but not considered: other populations, failure costs, ethical or deployment consequences, practitioner constraints.
   8. **"So what?"** If every claim holds, what changes for the field? Compare against the closest prior work the artifact cites.
3. **Grade severity against the pre-committed norm**: `critical` (the main conclusion does not follow without new evidence), `major` (a claim must be narrowed or a stated analysis is missing), `minor` (clarity or presentation). Apply the same standard to every finding. Do not raise severity because of tone or lower it because a fix seems easy.
4. **Write the strongest counter-argument** as one coherent paragraph that a skeptical expert could defend. This is the single most useful output for the authors.
5. **Bind each finding to text**: section and quoted span or table cell, the challenge it came from, why it matters, and the evidence or analysis that would resolve it. A finding without a locator is not reported.
6. **Self-check before handoff.** Remove findings that only restate the authors' own limitations without adding a new consequence. Check that findings about wording are not graded as substantive. Confirm every pre-committed fatal condition was tested.

## Local example and completeness check

The [synthetic review record](assets/synthetic-review.json) is the worked example in JSON. From the skill directory, run:

```sh
node scripts/check-adversarial-review.mjs < assets/synthetic-review.json
```

The checker reads one version-1 record (up to 64 KiB) from standard input and prints a receipt with findings counted by severity. It checks that the pre-commitment names the same revision and is dated before the findings, that all eight challenges have an outcome (a finding, nothing found with a note, or blocked with a note), that every finding has a valid severity, locator, text, and resolution path and is listed under its challenge, that the counter-argument is present, and that every pre-committed fatal condition was tested. Exit 0 means complete; exit 2 lists failed checks; exit 1 means malformed input. It does not judge whether a finding is correct or fairly graded.

## Handoff

Return a review record with: the artifact revision, the pre-commitment, one row per challenge (finding or "run, nothing found"), severity-ranked findings with locators and resolution paths, the strongest counter-argument, and any blocked challenges. Send it to the internal peer-review owner (`research-manuscript-peer-review`), who reconciles it with other reviewers without deleting dissent. The adversarial review does not accept or reject the work and does not edit the artifact.

## Acceptance check

- The pre-commitment is dated before the findings and names the artifact revision.
- All eight challenges have an outcome.
- Every finding has a locator, a severity from the pre-committed norm, and a resolution path.
- The counter-argument is specific to this artifact, not a generic critique.

See the [worked example](references.md#adversarial-review-example) for a complete record on a synthetic manuscript.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
