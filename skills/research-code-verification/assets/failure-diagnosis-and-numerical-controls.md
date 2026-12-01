# Research code verification controls

Use these offline controls to keep observation, interpretation, and proposed changes separate. The records are first-party fiction; the checks provide no evidence about an external package, experiment, dependency installation, permission, or scientific claim.

## Failure diagnosis handoff

Use the [diagnosis, setup, and retry procedure](research-code-handoff-audit.md#hand-off-diagnosis-without-applying-the-repair). In this replay, pin the failing input, stage, traceback, and hypothesis. A valid input parses under the same dependency that reports a syntax error for the failing input; the explicit unavailable-parser branch gives a separate control. Parser absence is ruled out for this fixture only. Input validation remains a proposal. After setup-only repair, a wrong amount and a correct label produce different outcomes.

## Implementation conformance ledger

See [implementation conformance](research-code-handoff-audit.md#record-what-the-evidence-supports) for the ledger and its status rules. The replay below checks these distinctions without editing the implementation.

## Numerical controls

Use the [original convergence checks](convergence-and-sensitivity-cases.md#original-checks) to separate the refinement trend, the comparison with an independent reference, and bounded failure. The controls below add a third mesh, event timing, and unit compatibility.

- **Heat mesh:** Extend the [16- and 32-cell diffusion replay](convergence-and-notebook-preflight-replay.md#compare-resolutions-without-changing-the-question) with an 8-cell result evaluated by the same stencil's discrete Fourier modes. Compare at the original timestep and terminal time, against the continuous reference at each mesh's own nodes. Exclude the completed unstable timestep run from the refinement trend.
- **Conservation:** Reuse the [completed-coarse-run conservation control](fixed-grid-convergence-control.md#consolidated-check-completed-coarse-run-fails-conservation). This replay separately applies a `0.001` fine-grid error bound to the reported reference error; it does not clear the coarse conservation failure.
- **Cutoff:** On a dimensionless synthetic discharge curve, compare two meshes with interpolation, then compare interpolation with first-below-cutoff sampling on the fine mesh. Report whether the event time meets the fixed cutoff separately from the fixed-reference residual of a second channel. Completion alone does not establish correct termination.
- **Materials:** Convert compatible length units before comparison. Report solver outcome, mesh stability, and reference agreement separately. A failed solve may coexist with a missing reference. Do not calculate a reference residual for mismatched dimensions, and do not validate a stable result merely because the mesh values agree.

From the checkout root, run the shared acceptance fixture and its reused conservation check:

```text
node --test test/research-code-verification/failure-diagnosis-and-numerical-controls.test.mjs test/research-code-verification/assets/fixed-grid-convergence-control.test.mjs
```
