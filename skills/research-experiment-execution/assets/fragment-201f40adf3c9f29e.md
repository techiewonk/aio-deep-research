# Replay a local multi-run registry

This fixture uses synthetic toy sorting records. It does not train models, run evaluations, or promote an artifact. It rebuilds an index of supplied records, retaining failed attempts and valid nulls separately, and resolves evaluations by exact model digest rather than by name, timestamp, or step.

Copy the JSON block to a disposable local file. From the skill bundle, run `node scripts/check-fragment-201f40adf3c9f29e.mjs` with that file on standard input (for example, add `< capture.json` in a POSIX shell or pipe `Get-Content -Raw capture.json` in PowerShell). The checker uses Node.js 22+, reads at most 64 KiB, and returns a JSON snapshot on standard output. Save it under a new filename if needed; the checker does not modify or persist its inputs.

```json registry-capture
{
  "schemaVersion": 1,
  "runs": [
    {"id":"sort-failed","config":{"width":"8"},"execution":"failed","outcome":"not-assessed"},
    {"id":"sort-v1","config":{"width":"8"},"execution":"completed","outcome":"null","rerunOf":"sort-failed"},
    {"id":"sort-v2","config":{"width":"16"},"execution":"completed","outcome":"other","rerunOf":"sort-v1","model":"toy-sort-stable-v2"}
  ],
  "histories": [
    {"id":"v1-validation","runId":"sort-v1","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"pass","samples":"[[1, 6], [2, 0]]"},
    {"id":"v2-validation","runId":"sort-v2","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"pass","samples":"[[1,4]]"},
    {"id":"v2-training","runId":"sort-v2","ablation":"sort-width","split":"training","metric":"misplaced","axis":"pass","samples":"[[1,3],[2,2]]"},
    {"id":"v2-batch-axis","runId":"sort-v2","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"batch","samples":"[[1,1]]"}
  ],
  "evaluations": [
    {"id":"eval-validation","modelDigest":"614eddd59cbd3ce70414cac14a460af171dd59952505ab2e6792067b6e38b8eb","historyId":"v2-validation"},
    {"id":"eval-training","modelDigest":"614eddd59cbd3ce70414cac14a460af171dd59952505ab2e6792067b6e38b8eb","historyId":"v2-training"},
    {"id":"eval-orphan","modelDigest":"fb5c375f8797d102fd1d2506f50c368236c43d58314700bace2b147ca5e6ae29","historyId":"v2-batch-axis"}
  ],
  "decisions": [{"id":"accept-width","acceptedRunId":"sort-v1"}],
  "comparisons": [
    {"id":"validation-only","leftHistoryId":"v1-validation","rightHistoryId":"v2-validation"},
    {"id":"cross-split","leftHistoryId":"v2-training","rightHistoryId":"v2-validation"}
  ],
  "exports": [{"id":"width-review","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"pass"}]
}
```

Check that the accepted decision stays on `sort-v1` even after the changed-config rerun. The validation export keeps both pass-based histories and their original SHA-256 values, while reporting the batch axis and training split exclusions. The validation comparison marks step 2 missing on the right (not zero and not filled from training); the left value of zero remains an observation. The cross-split comparison refuses to return rows despite an equal step 1. Two evaluations resolve to `sort-v2` and its run digest; the orphan stays unresolved despite its history having a run ID.

A history digest hashes the exact UTF-8 text of the `samples` field before parsing; rerendering the same points does not reproduce that digest. The registry also keeps the history ID, run ID, split, metric, and axis as separate fields. The run digest binds the normalized run record (including its ID, config, status, predecessor ID, and model digest). Duplicate model digests across training runs are rejected as ambiguous. The fixture treats the `model` string as the synthetic artifact bytes, not as an upstream artifact or a file to fetch.
