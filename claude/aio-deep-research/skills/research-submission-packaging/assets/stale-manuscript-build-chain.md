# Check a staged manuscript build

Run this read-only check before deciding whether to promote a staged manifest. It joins a literature branch and a figures branch to one exact candidate, then checks both the audit receipts and the recorded build. Passing claim and citation receipts cannot make an earlier PDF current.

```text
node scripts/check-stale-manuscript-build-chain.mjs CANDIDATE_DIR RETAINED_CHAIN_SHA256
```

Run from the skill directory with a trusted, quiescent local stage. Retain the SHA-256 of the exact `chain.json` bytes separately. Do not recompute that expected pin from files you are trying to verify.

## Stage layout and pins

Use schema version `1` and generated UTF-8 JSON (`JSON.stringify(record, null, 2)` followed by LF). The checker reads the following fixed local paths; record content cannot select other paths or executables.

| File | Kind and bindings |
| --- | --- |
| `chain.json` | `stale-manuscript-build-chain`: `candidateSha256`, `checklistSha256`, `worklistSha256`, `logSha256`, `reviewSha256`. |
| `candidate.json` | `manuscript-chain-candidate`: `manifestSha256`, `requirementsSha256`, `literatureSha256`, `figuresSha256`. |
| `literature.json`, `figures.json` | `manuscript-chain-branch`: `id` is `literature` or `figures`, `name` is `references.tex` or `figure.tex`, respectively, and `sourceSha256` matches the exact `bibliography` or `asset` row in the build manifest. |
| `worklist.json` | `submission-review-worklist`: binds `candidateSha256` and `checklistSha256`; requires exactly `outline`, `packaging`, `claim`, and `citation`. Each recorded pass needs a candidate pin, checklist pin, result and evidence digest. |
| `checklist.json` | Exact checklist bytes bound by the chain and worklist. |
| `manifest.json`, `requirements.json`, `recorded.log`, `build-review.json`, `manuscript.pdf`, `inputs/` | The input manifest, requirements, normalized build log, retained build review, output and files for [manuscript build preflight](../scripts/check-manuscript-build.mjs). Declare every expected TeX asset even when missing; otherwise the manifest does not represent the intended build. |

The [chain checker](../scripts/check-stale-manuscript-build-chain.mjs) runs the existing [receipt checker](../scripts/check-submission-receipts.mjs) and build preflight. If figure bytes drift under an unchanged candidate, the checker reopens outline and packaging. For a newly pinned candidate, all retained receipts for an earlier candidate are stale until reviewed again. Keep the failed build record, including its observed exit and diagnostics; do not reuse a previous PDF as the output of that attempt.

- Exit `0`, `recorded-chain-checks-current`: the build evidence and required receipts agree. This is not approval or promotion.
- Exit `1`, `blocked`: inspect `reviewChecks` for checks to reopen and `build.blockers` for missing inputs, failed builds, or stale outputs. Keep the last verified manifest outside the attempt directory and leave it untouched.
- Exit `2`: a pin, layout or record was invalid. Restore the exact evidence or stage a new, independently reviewed candidate.

The checker does not execute TeX, interpret checklist applicability, verify the substantive audit behind an evidence digest, or authorize submission. Its build check verifies the recorded relationship between inputs, log, review and PDF bytes. It does not prove that an untrusted producer actually ran the compiler.
