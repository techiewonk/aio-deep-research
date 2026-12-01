# Anchored readiness rubric

## Consecutive anchors

Rate each dimension by its consecutive satisfied anchors, starting at the first. Report the first unmet anchor as the reassessment trigger. A missing access record stays `unknown`, not failed or passed; obtain the revisioned fixture access record before reassessing. Later coverage evidence does not bypass an unmet earlier anchor. Actual access is unverified.

In the toy `coverage-v1` record, pin `anchors-v1` and retain the coverage locator `coverage-v1#/dimensions/0`. The coverage evidence is `[true, false, true]`: only the held inventory manifest counts; “Every fixture item is listed” is the first unmet anchor and “Every entry has a location” remains unmet in this rating. Access has no locator: first obtain the revisioned access record for the toy cabinet, then assess the recorded successful fixture read. This does not verify live access.
