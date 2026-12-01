# Frozen manuscript review rehearsal

This fixed, fictional internal review uses a text export with page markers, one prior revision and one repaired candidate, a synthetic comparison contribution and a set of declared review events. It is not a real manuscript review, submission, editorial decision, scientific result or release. The checker uses only bundled fixture bytes; it does not open a PDF, OCR a scan, use a venue site, or verify reviewer identity, timing, independence or the truth of a finding.

From this skill directory, run `node scripts/check-frozen-draft-panel-and-econometric-handoff.mjs` with a trusted local Node.js. The command takes no input, writes a JSON receipt to stdout and does not contact providers. A successful run means the rehearsal produced a receipt, not that the draft was cleared.

## Adjudicate on a frozen draft

1. Freeze the draft and list expected sources and sections. On this fixture, Methods, Results and Appendix have locations on pages 1–3. The separately expected Supplement is unavailable; an extracted Appendix heading does not imply the sensitivity table exists.
2. Record separate first looks against the frozen bytes before disclosing earlier findings. Keep each report's original finding IDs and methods assessment. Here `r-alpha` and `r-beta` disagree on methods; their scores 0 and 2 are retained, not averaged. `r-gamma` follows disclosure, so its report is non-independent. Retain its distinct estimand concern `f-07` on its own evidence.
3. Validate each quote against its pinned source before deciding whether to merge it. `f-01` is the canonical inference concern; `f-02` and `f-03` merge into it. `f-05` is rejected because it quotes the earlier revision; `f-06` is unverified because the Supplement is unavailable. This register is not a later fix-verification record.
4. Build the section and severity views from the canonical IDs, preserving the section links contributed by duplicates. `f-01` spans Methods and Results but has one severity. The distinct Appendix blocker is `f-04`. The disposition is provisional and the methods assessment remains uncertain until the open conditions are addressed.

## Review the estimand, inference and timing separately

- Compare the estimand in Methods line 3, the weighted mean implementation at analysis line 1, and the equal-weight assumption at derivation line 1. Require either an implementation consistent with equal student weights or a revised estimand and derivation consistent with the weights actually used. Then require a rerun.
- Compare the assignment in Methods line 4 with the uncertainty in Results line 8. A school receives one assignment; treating students as independent assignment units cannot establish design-aligned uncertainty. Request a result based on the documented school assignment scheme that accounts for the small number of schools, or report a descriptive contrast without causal clearance. The bundled weighted and unweighted arithmetic both match the advertised 6-point contrast; this does not resolve either objection.
- Rank the staggered-adoption fixed-effects objection as major, below the inference blocker. Ask for cohort-by-time effects using not-yet-treated schools where possible, and mark comparisons that have no eligible control cohort. The arithmetic replay is not a fixed-effects rerun or an identification check.

## Check the full-draft handoff before reconciliation

For the fictional venue rule, verify that Results contains the mandatory early-versus-later comparison. Confirm that the assembler had the full original worker reply, not just a summary, and account for failed assignments. On the original draft, the comparison and reply are absent and the final review references earlier bytes. Each is enough to withhold readiness.

On the repaired draft, check the restored comparison and the full reply. Require a distinct final-reader label to record located findings on the full candidate before audit disclosure, then reconcile those finding IDs against the separately pinned audit on the same draft. A stale review, self-review, empty first-look findings or out-of-order record cannot stand in. The repaired fixture records reconciliation but keeps its Appendix finding open and delivery withheld. The event order is a rehearsal of the check, not proof of real isolation, access or delivery.
