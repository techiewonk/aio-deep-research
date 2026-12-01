# Anchored failure-mode ranking

## Three-scale toy priority

Record three dimensions with anchors ordered from 1 to 3:

| Dimension | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Severity (`toy-severity-v1`) | Cosmetic | Task delayed | Task blocked |
| Occurrence (`toy-occurrence-v1`) | One scripted trial | Two scripted trials | Three or more scripted trials |
| Detectability (`toy-detectability-v1`) | Automatic flag | Review needed | No routine detection |

Sort complete rows by descending product, then ID ascending on ties. Expected fixture order: inaccessible submit (18), ambiguous label (8), truncated heading (1). Missing detectability is pending, not zero. Reject a whole comparison if any row declares an incompatible severity scale. These ratings are toy priorities, not safety or release decisions.
