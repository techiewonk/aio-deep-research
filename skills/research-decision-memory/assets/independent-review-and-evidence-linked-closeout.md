# Review decisions and close research actions

Use these local projections to keep frozen review inputs, dissent, and closure evidence together without treating a report as a decision. Supply already recorded synthetic inputs; this helper does not seal submissions, verify evidence or people, monitor revisit dates, or authorize any change. An authorized reviewer must respond separately to resolve a disputed decision.

## Independent review packet

Pass the two frozen versions to `reviewPacket` with numeric submission and comparison-open times on the same scale, recorded exposure flags, separate late amendments, and dissent. A frozen review is independent only if it predates comparison and explicitly records no prior exposure. Keep the late amendment alongside, not in place of, the originals. The synthesized disposition remains `pending-authority`.

## Evidence-linked closeout

- `closeout` closes an action in the report only when its passing verification references the current criterion and includes an evidence pointer. A `done` marker is not verification. Keep the other action's owner and due date for the next review; retain dissent regardless of closure.
- `revisitMinimum` compares a recorded result with the frozen minimum on or after the ISO revisit date. A miss with evidence opens an owned `retain`, `revise`, or `reverse` recommendation for disposition; it does not supersede the decision.
- `taskReflections` selects completed studies by exact task type. Lessons remain provisional, while corrective results carry the same closure and carry-forward fields as the closeout.
- `reviewControl` records the positive finding and the missed prespecified control separately. Assign a corrective action with owner and date and link it to the missed-control record. That link explains why the action exists; it does not verify the correction.
- `traceDeviation` retains failed and pivoted branch records with actor and evidence, and preserves the original plan beside the recorded human disposition. Close only for the exact completed artifact and current approved amendment with a matching passing verification. An old invariant remains visible as obsolete and cannot close the record. A tool's suggestion cannot substitute for a recorded human disposition.

## Checkout verification

From the repository root, run `node --test test/research-decision-memory/scripts/check-independent-review-and-evidence-linked-closeout.test.mjs`. The cases below use the first eight characters of the frozen criterion digest; each has separate original and consolidated observations. They use fictional shelf studies only. Packet `B-a47f89375e5e0482` supplies the acceptance criteria and provenance; no upstream implementation is used.

| Fragment | Criterion | Original observation | Consolidated observation |
| --- | --- | --- | --- |
| `F-24c48c386282f557` | `84b3cdfc` | Exposed frozen view is non-independent; dissent and pending authority remain. | Two frozen views and a distinct late amendment remain. |
| `F-24c48c386282f557` | `97c52b58` | Independent submissions and post-discussion amendment keep separate versions and dissent. | Versions stay separate and pending even with both originals independent. |
| `F-24c48c386282f557` | `10a7388c` | A checked action closes, but a done-only action carries into the next review. | Unverified or stale checks cannot close it; owner, date, and dissent remain. |
| `F-24c48c386282f557` | `20ed27f6` | Missed frozen minimum opens an owned, evidenced disposition recommendation. | The revisit retains dissent without closing unevidenced work. |
| `F-fdab67756eaab1e1` | `5a4143fa` | Task-type retrieval returns both the provisional lesson and verified closure. | The unsupported action carries forward with owner and date; dissent stays. |
| `F-fdab67756eaab1e1` | `5e2746a5` | Failed and pivoted branches and their evidence remain; actors distinguish tool suggestion from recorded human disposition. | Both branches remain and the old check cannot close the record. |
| `F-fdab67756eaab1e1` | `6c4f1a4f` | Positive finding and missed control stay separate; one corrective action cites the omission. | The omission link does not close the action; verified current closure and dissent stay. |
| `F-fdab67756eaab1e1` | `86ba5f90` | The completed deviation, original plan, amendment and passing check are linked; the obsolete invariant is flagged. | Both branches remain and only the current approved amendment can close. |
