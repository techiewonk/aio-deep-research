# Computational pilot dry run

Use this exercise before proposing a computational pilot. It checks how a local receipt records blockers, separates execution stages, and protects a verification reserve. It supplements the generic declared-check receipt in [the owner skill](../SKILL.md); neither receipt grants permission to proceed.

## Version-bound preflight

Freeze the exact manifest bytes. Pin the required analysis runtime and input asset by SHA-256, mark OCR optional, and declare required toy device capabilities and whether the run resumes from a checkpoint. Record the manifest digest and the supplied evidence-path, runtime, asset, checkpoint and device observations. Report all setup blockers together, including a missing runtime and stale input on the same manifest. Keep input unavailable distinct from wrong asset digest, and checkpoint/runtime mismatch distinct from either. The same fictional checkpoint matches runtime A but not runtime B; the known-good control passes on A. An absent OCR dependency limits the exercise to the text fixture; it does not waive required checks.

Keep the observations of each attempt separate. A blocked preflight never reaches the negative control. A failed negative control stops before the harness. In a later clear attempt, a stalled harness leaves the result unassessed, even if the control passed. Classify a completed, explicitly invalid result at the result stage instead. None of these records reports a successful research result.

## Resource and budget receipt

- Use allocated cores and workspace, not host totals. With two allocated cores and 3 GiB of workspace, hold 1 GiB in reserve. Only one worker at 1.2 GiB fits in the 2 GiB left. The 4 GiB accelerator plan cannot be selected from an unknown allocation; keep it unknown and propose the bounded CPU fallback. The model does not measure or reserve actual resources.
- Before each setup, build, or verification unit, check the stage allocation and total cap. Protect the verification reserve from other stages. In the planted stop, setup spends 1 unit, the first build spends 2 of 2, and the second build never starts. Verification spends 0; 2 units remain reserved. Hold for owner review rather than retrying or moving the reserve. These are modeled cost units, not elapsed time or money.
- In the uncapped-by-stage comparison (build cap 4, total cap 8, verification reserve 2), the same local typed-array fill-and-sum path runs at 4,096 and 16,384 elements. The test prints per-size wall-clock milliseconds from just before allocation through sum completion. It also reports the actual byte length of the sole live work buffer at its peak: 16,384 and 65,536 bytes respectively. The peak excludes process RSS, runtime overhead and accelerator memory. The times are local samples, not estimates of scaling on another workload. Operator and reviewer labels are fictional roles, not signatures.

## Reproduce from the source checkout

Run from the repository root with Node.js. The focused tests run the two fragments separately and retain distinct original and consolidated checks. TAP diagnostics report timings and tracked buffer peaks for each measured replay.

```sh
node --test --test-name-pattern=F-282 test/research-pilot-readiness/scripts/check-computational-pilot-preflight-and-budget.test.mjs
node --test --test-name-pattern=F-9dc test/research-pilot-readiness/scripts/check-computational-pilot-preflight-and-budget.test.mjs
```

The preflight and allocation records use fictional observations: they do not probe the host, verify access to evidence, inspect a native runtime or device, or start external work. Actual compatibility, access, instrumentation on a real workload, and any live-pilot approval still require separate evidence.

## Grouped fixture handoff

Inspect only the supplied toy mapping’s own enumerable key names. Return missing required names and undeclared names as separate outcomes; an absent optional name is not reported as missing. Never include values. A reported dummy rotation remains unverified; do not supply live environment records.

Use `resourceReceipt` and `preflight` from the existing [computational pilot checker](../scripts/check-computational-pilot-preflight-and-budget.mjs). The grouped fixture uses the one-worker allocation after reserve described above and leaves unobserved accelerator capacity unknown. Its clear control, wrong checkpoint runtime, wrong asset digest, and unavailable input yield four distinct receipts tied to the same manifest digest. No install, download or execution follows; actual limits, availability, execution authority and disclosure remain open.
