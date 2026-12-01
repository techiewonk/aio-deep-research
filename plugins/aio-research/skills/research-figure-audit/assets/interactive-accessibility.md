# Synthetic interactive figure review case

A local research figure updates its series when a group is selected. The caption names the measure and units, and the data view is meant to expose the values after filtering. Record the exact delivered build and test environment for each finding.

| Task | Observation in the illustrative first build | Required follow-up |
|---|---|---|
| Select another group with the keyboard and read its values | Focus reaches the selector, but individual values are only exposed on hover. | Provide a keyboard-operable equivalent. Retest the full task, not just focus order. |
| Confirm the selected group using a screen reader | Not tested; no supported screen reader was available. | Leave the check open and record the missing test environment. |
| Use the equivalent data view after filtering | Data view shows all groups while the plot shows only the selected group. | Verify that both views use the same selection, data, and units. |

A replacement build needs its own manifest. Do not close the first or third finding until the corresponding task is retested. Do not mark the screen-reader check as passed because the other changes were verified. These are synthetic review notes, not measured results or a conformance claim.
