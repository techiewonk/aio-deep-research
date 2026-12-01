# Local submission review replay

From the source checkout, run `node --test test/research-submission-packaging/scripts/check-disclosure-conflict-and-bibliography.test.mjs`. To inspect the records, run `node skills/research-submission-packaging/scripts/check-disclosure-conflict-and-bibliography.mjs`. The commands use original fictional Lantern Index records. The replay reads no user files and changes no inputs.

## Fragment 1: Disclosure, conflicts and integrity

Use the [scope and revision comparison](contribution-declaration-bounds.md#acceptance-comparisons) for the disclosure cases in both fragments.

- **Prose assistance:** The figure-only declaration misses `intro.tex:2:1-19` and `appendix.tex:2:1-21`. Both remain in scoped human review for voice, claims and applicable policy.
- **Figure history:** Pin the supplied `lantern-r3` checklist and both figure digests. `shelf` has uncertain history and a recheck date of `2031-05-08`. Replacing the checklist with `lantern-r4` reopens both checklist-bound reviews without changing either figure. The original and revised checks retain the original pin.
- **Peer-review handoff addendum:** Attach one row per author–reviewer pair before reviewer selection. Preserve the held source locator and any relevant dates. The same-name roster entry is ambiguous, the affiliation records overlap in 2024–2025, and the held 2022 byline names both coauthor IDs. Route all three to a human for disposition; do not use the exercise to probe private sources, infer identity or select reviewers.
- **Integrity ledger:** The current comparison matches `table.txt:2`, cannot check `annex.txt:3`, and omits prior finding `I-LANTERN-01`. The inaccessible exhibit and the unresolved finding are separate blockers. Replay stale and unnamed closure evidence against the [requirement for current, specifically located evidence](frozen-candidate-review.md#review-the-candidate-and-its-inputs), then separately replay the current candidate receipt naming the exact finding and held recount. Only the named finding reconciles in the last case; coverage is still incomplete.

## Fragment 2: Bibliography and accountable disclosure

- **Bibliography replay A:** `lanter` in `intro.tex` is missing and has a near match (`lantern`). The unused valid entry and malformed `damaged` entry are separate findings. Replay B puts `shelff` in the active appendix while retaining the exact `lantern` use in the introduction. Both replays report file, line and column, omit the commented draft include, and leave the input digests and literal citation keys unchanged. A near match is a suggestion, not a replacement.
- **Two editing uses:** Keep the introduction voice disposition and appendix claims disposition separate under the local policy. An extra declaration claim at `results.tex:4:1-8` lacks an accountable record and is blocked. In the separate figure-only run, both prose scopes are omitted and remain pending.
- **Editing and idea generation:** In the complete declaration run, the idea paragraph at `intro.tex:3:1-18` lists the methods reader under `lantern-r3`, but its author decision remains unverified. In the figure-only run, the prose and idea scopes are both omitted and review is pending.

The bibliography scan only handles the literal fixture grammar; it is not a TeX or BibTeX parser or a compiler. The other receipts compare supplied fictional records, not real identities, permissions, policies or evidence. No native rendering, release decision, submission or external delivery is performed.
