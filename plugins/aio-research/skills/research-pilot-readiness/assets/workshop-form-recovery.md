# Workshop form recovery

## Practice form correction and expiry

`replayPracticeForm` exercises a small state machine: advance after entering the same practice age band twice, submit an invalid workshop code, try to correct it without restarting, then let the draft expire and attempt recovery. The baseline records the repeated entry, failed correction and lost input. The changed configuration uses the same task to check that the draft survives and the code can be corrected in place. Keep each configuration and its trace under its own revision. The shared fixture reuses [the declared-check receipt](../scripts/check-readiness.mjs) for separate digest-pinned failure and retest receipts rather than creating a second readiness gate. The [interface-observation delta checker](interface-observation-revision-delta.md) serves a different purpose: it compares pinned scanner findings, not task traces.

In `practice-v1` restarting is required and recovery returns an empty draft; in `practice-v2` the draft preserves `practice-band` and the invalid code for correction, then completes. Record the original failed receipt and the changed configuration’s passed declared checks under different fixture digests.

## Error, timeout and resume

Replay valid entry, error, resume, and a second entry followed by timeout and resume on both revisions. Inspect the trace at the error, timeout, and resumed states. The revised model must retain the answer and provide a Resume instruction. This checks model state, not whether someone can find or use the control.

In `enrollment-r2`, record repeated entry, lost input on timeout, and an unexpected timeout; both error and timeout drop the answer. `enrollment-r3` adds retention on both branches, a timeout warning and the “Choose Resume to return to your answer.” instruction. Keep both branches and the resulting states visible; browser, native, and participant observations remain open.
