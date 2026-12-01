# Replay a finding against its counterexample

Use the exact held fixture to test the proposed consequence. This is an observed reader-output comparison, not a source line-locator check.

## Inclusive bounds counterexample

`challengeFinding` compares the reader's observed IDs with documented one-based inclusive bounds. Record the proposed consequence, strongest counterargument, fixture digest, bounds, expected IDs and actual IDs. Review the dispositions separately:

- The inclusive reader returns Beech, Cedar and Dogwood for rows 2 through 4. Keep the disproval in the review record but exclude the suspected off-by-one from confirmed findings.
- The short reader returns only Beech and Cedar under the same bounds: the missing Dogwood confirms that separate mismatch. The final reader output rules out the counterargument that the adapter restored the row.
- The alternative reader was not run. Record it as `unperformed`, not confirmed, disproved or cleared.
