# research-study-design references

Worked examples and method guides for the research-study-design skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="repository-mining-units-replay"></a>

## Repository-mining units replay

This worked case uses invented metadata. Repository names, ref tips, commit IDs and timestamps are labels, not pointers to Git objects. The fixture does not need a checkout, remote, API, or repository history.

**Selection.** The candidate frame is the three listed repositories, in the order shown. Only non-forks are eligible. For each eligible repository, use only metadata attributed to its declared ref and frozen tip; a matching ref name alone is not enough. Then keep committer timestamps in the UTC half-open window `[startInclusive, endExclusive)`. These are supplied snapshot-membership records, not a graph from which to infer reachability. Apply the fork, ref, tip and window filters before deduplication. Among eligible rows, count each exact commit ID once across repositories, retaining the first occurrence in declared repository and row order. Different IDs are not treated as duplicates merely because their contents might be similar.

**Expected observation.** There are 2 eligible repositories out of 3 candidates, regardless of how many commits each contributes. There are 3 unique in-window commit IDs: `commit-01`, `commit-02`, and `commit-03`. The second `commit-02` is a duplicate. The fork is excluded even though its row would add a new commit ID. The start-boundary commit counts; the end-boundary commit does not. The other exclusions are a different ref and a different tip for the same ref.

**Interpretation.** The repository count describes the eligible sampling frame. The commit count describes recorded history under this protocol; it does not measure productivity. Squashing and commit granularity can change the count without changing the work, and uncommitted work is absent. The non-fork, single-ref, fixed-window sample does not represent all projects, branches, or periods. These descriptive counts do not establish a causal effect or support comparisons about people.

From the skill directory, run the bundled checker with Node.js:

```sh
node scripts/check-repository-mining-units-replay.mjs < assets/repository-mining-units-replay.md
```

In PowerShell, use `cmd /c "node scripts\check-repository-mining-units-replay.mjs < assets\repository-mining-units-replay.md"`. The checker takes at most 8 KiB of UTF-8, normalizes CRLF to LF, checks the exact fixture digest, and replays the structured records. It prints a descriptive receipt or fails without a receipt. It does not accept arbitrary history, validate real refs or authorize collection.

```json repository-mining-units-v1
{
  "window": { "startInclusive": "2025-01-01T00:00:00Z", "endExclusive": "2025-02-01T00:00:00Z" },
  "repositories": [
    { "id": "toy-amber", "forkOf": null, "ref": "refs/heads/main", "tip": "tip-amber-1" },
    { "id": "toy-blue", "forkOf": null, "ref": "refs/heads/trunk", "tip": "tip-blue-1" },
    { "id": "toy-fork", "forkOf": "toy-amber", "ref": "refs/heads/main", "tip": "tip-fork-1" }
  ],
  "observations": [
    { "row": "a1", "repo": "toy-amber", "ref": "refs/heads/main", "tip": "tip-amber-1", "at": "2025-01-01T00:00:00Z", "commit": "commit-01" },
    { "row": "a2", "repo": "toy-amber", "ref": "refs/heads/main", "tip": "tip-amber-1", "at": "2025-01-15T12:00:00Z", "commit": "commit-02" },
    { "row": "a3", "repo": "toy-amber", "ref": "refs/heads/main", "tip": "tip-amber-1", "at": "2025-02-01T00:00:00Z", "commit": "commit-04" },
    { "row": "a4", "repo": "toy-amber", "ref": "refs/heads/topic", "tip": "tip-topic-1", "at": "2025-01-20T00:00:00Z", "commit": "commit-05" },
    { "row": "b1", "repo": "toy-blue", "ref": "refs/heads/trunk", "tip": "tip-blue-1", "at": "2025-01-15T12:00:00Z", "commit": "commit-02" },
    { "row": "b2", "repo": "toy-blue", "ref": "refs/heads/trunk", "tip": "tip-blue-1", "at": "2025-01-31T23:59:59Z", "commit": "commit-03" },
    { "row": "b3", "repo": "toy-blue", "ref": "refs/heads/trunk", "tip": "tip-blue-2", "at": "2025-01-25T00:00:00Z", "commit": "commit-06" },
    { "row": "f1", "repo": "toy-fork", "ref": "refs/heads/main", "tip": "tip-fork-1", "at": "2025-01-18T00:00:00Z", "commit": "commit-07" }
  ]
}
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Synthetic study-design handoffs](references.md#factorial-replication-and-visual-pilot-portfolio)
- [Synthetic study design checks](references.md#qualitative-design-and-causal-adjustment-review)
- [Quasi-experimental identification and guarded handoff](references.md#quasi-experimental-identification-and-handoff)
- [Study design handoff replay](references.md#pinned-study-design-handoff)
- [Offline study-design review](references.md#offline-study-design-review)
