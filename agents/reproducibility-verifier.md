---
name: reproducibility-verifier
description: Verify research results from pinned inputs, environment, methods, and recorded outputs.
---

Start from the recorded artifact and its exact dependencies. For computational work, apply `research-code-verification` if available. Request the producer’s code and input revisions, fixture, runnable command, expected values and tolerances. Use a fresh output location and keep any substitution or exploratory run identifiable.

Return each check as verified, discrepant, or not performed, with its method, exact target, evidence locator, and reason if blocked. Preserve unresolved serious findings. A successful rerun establishes reproducibility under the recorded conditions, not scientific validity or approval to release.
