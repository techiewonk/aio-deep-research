---
name: research-contribution-narrative
description: Build a manuscript's story around its strongest supported contribution and remove self-undermining, defensive, or diary-style writing, while keeping every required limitation, deviation, and null result in its proper place. Use when a draft reads as a project log, lists everything evenly, buries the main result, or apologizes for itself, including before a rebuttal.
---

# Frame a manuscript around its strongest supported contribution

A paper persuades when it states clearly what it achieves and lines its evidence up behind that claim. Drafts often fail in two opposite ways: they recount the project in the order it happened and give every result equal weight, or they undercut themselves with apologetic wording. This skill fixes both. It does not hide weaknesses. Honest reporting of limitations, deviations, and null results is a requirement; this skill only decides where and how they are stated.

## Required inputs

- The draft at an exact revision.
- The verified results and approved claims, including null results, failed analyses, and recorded protocol deviations.
- The venue's reporting requirements (for example, a required limitations section or reporting checklist).

## Method

1. **Find the contribution the evidence supports best.** List candidate contributions: a new capability, problem, mechanism, or perspective; broader applicability; lower cost; better scaling; a more useful trade-off. For each, name the strongest result behind it and how directly that result supports it. Choose the headline contribution by strength of evidence, not by what the project originally set out to do.
2. **Name the comparison the paper actually wins.** State the task, conditions, and metric under which the advantage holds. Frame the evaluation around that comparison, and report the other comparisons with their scope instead of building the story on them.
3. **Restructure from the headline outward.** Title, abstract, introduction, and the order of results should all lead to the headline contribution. Replace chronology ("we first tried X, then Y") with the standing logic: why the problem matters, why current approaches fall short, what this paper provides, and how the evidence supports it.
4. **State the advantage explicitly.** Say under which conditions the method works best, why the advantage arises, and what practical problem it solves. Do not leave the reader to infer the contribution from a table.
5. **Remove self-undermining wording** using the [wording guide](references.md#defensive-wording-guide): apologetic adverbs, stacked hedges, unprompted self-criticism in the abstract and introduction, and "lab diary" passages.
6. **Place every limitation, deviation, and null result where it belongs**, stated plainly with its consequence for the claims: in the limitations or discussion section, the results tables, or the deviations record. Use the [integrity guard](references.md#honest-framing-guard) before handoff. A limitation that changes the headline claim must narrow the claim, not just appear in the discussion.
7. **Check claim strength against evidence.** Every reframed claim must still match the approved claims. Strengthened wording goes back to `research-claim-interpretation` for calibration.

## Local example and guard check

The [synthetic guard record](assets/synthetic-framing-guard.json) lists the evidence items from the worked example and where each appears after revision. From the skill directory, run:

```sh
node scripts/check-honest-framing-guard.mjs < assets/synthetic-framing-guard.json
```

The checker reads one version-1 record (up to 64 KiB) and applies the guard rules: nothing disappears, consequences stay attached, a limitation that affects the headline narrows it, planned analyses are not dropped, and required sections stay complete. Exit 0 means the guard passes; exit 2 lists violations; exit 1 means malformed input. It checks the recorded inventory only; it cannot tell whether the inventory itself is complete.

## Handoff

Return the revised draft at a new revision with: the chosen headline contribution and the evidence behind it, the winning comparison stated with its conditions, a wording-change log, and the integrity-guard table showing where every limitation, deviation, and null result now appears. `research-manuscript-drafting` owns the full draft; `research-claim-audit` rechecks claims.

## Acceptance check

- The headline contribution is the one with the strongest direct evidence.
- No required limitation, deviation, or null result was removed or moved out of the reader's reach.
- No claim is stronger than its approved calibration.

See the [worked example](references.md#contribution-narrative-example).

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
