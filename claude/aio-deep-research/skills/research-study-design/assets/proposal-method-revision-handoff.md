# Proposal method revision handoff

This synthetic example compares two measurement procedures for a toy checkout queue. It is a pre-experiment review, not a run plan or evidence of an effect.

## Keep the approved problem unchanged

Store the confirmed Part 1 as its own artifact. Record its reviewed SHA-256 separately from the proposal being submitted. Keep those exact bytes when drafting Part 2, including the question, outcome and non-goals. A change to Part 1 needs separate review; do not replace its pin as part of a method edit.

The following four compact JSON blocks represent separate held artifacts. For this example, the exact bytes of each are the single UTF-8 payload line, without the fences or line ending. Keep the reviewed pins outside the candidate records. A digest inside a record is a reference, not proof of approval.

```proposal-problem-v1
{"schemaVersion":1,"id":"queue-problem-v1","question":"Does a second toy checkout lane reduce median waiting time?","outcome":"Elapsed minutes from arrival to service","nonGoal":"Do not infer effects on purchase size."}
```

## Record the competing procedures

Each alternative references the same Part 1 pin and carries the same claim ID. Record a plain-language input, action and output for each alternative. A baseline must name the comparator that can test the claim under that exact method; do not borrow one from a sibling revision.

```proposal-method-a-v1
{"schemaVersion":1,"revision":"method-a","problemSha256":"273f1d7627eef41380001238d650ec998d19fc1e97171ce4bb2a6fafc3396c41","input":"Paper arrival and service timestamps from one-lane and two-lane toy queues.","action":"Pair arrivals with service starts and compare median waits across the two queue setups.","output":"Median wait difference in minutes for two lanes versus one lane.","claim":{"id":"wait-reduction","baseline":"one-lane-paper-timestamps"}}
```

```proposal-method-b-v1
{"schemaVersion":1,"revision":"method-b","problemSha256":"273f1d7627eef41380001238d650ec998d19fc1e97171ce4bb2a6fafc3396c41","input":"Synthetic service logs from the two-lane toy queue.","action":"Pair logged arrivals with service starts and calculate the median elapsed time.","output":"Median wait in minutes for the two-lane queue only.","claim":{"id":"wait-reduction","baseline":null}}
```

## Recheck approval and the claim independently

The held procedure review below applies only to the exact approved problem and method A bytes. Keep that record as history. Select method B for review without silently moving the approval or comparing against method A's paper baseline.

```proposal-procedure-approval-v1
{"schemaVersion":1,"decision":"approved","problemSha256":"273f1d7627eef41380001238d650ec998d19fc1e97171ce4bb2a6fafc3396c41","methodRevision":"method-a","methodSha256":"700ca108c6c32c4a28b8bd48771687e575552e254333c78a050ff2d0fb4116a0"}
```

For method B the procedure approval is **stale** and `wait-reduction` is **open** because there is no baseline. Withhold the experiment-design handoff. A current procedure approval by itself would not supply the missing comparison. Record an appropriate baseline and request review again for the resulting exact bytes. Even a complete handoff goes only to the next planning review; it is not authorization to run an experiment.
