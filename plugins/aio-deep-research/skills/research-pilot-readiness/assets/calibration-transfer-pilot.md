# Calibration transfer pilot

## Local transfer despite pooled repeatability

Declare the calibration revision, site IDs, absolute mean offset margin (1 °C), and maximum within-reference replicate range (2 °C) before comparing the records. Check paired readings within each site. The indoor and outdoor repeatability ranges both meet the fixture limit, and the pooled mean offset of 0.75 °C is within the margin. The outdoor offset of +3 °C fails it. Keep only the context-invariant reporting unit (degrees Celsius in these records) and hold the inherited indoor calibration claim for outdoor use. Before lifting the hold, repeat paired reference and replicate checks at the outdoor site against the pinned limits. The arithmetic is a fixture rule, not an inferential equivalence claim.

For the separate title-routing exercise, see [the pinned discovery probe](discovery-routing-probe.md#pinned-title-routing-cutoff).

Check the supplied plan against its SHA-256 pin before using its limits. A matching digest does not authenticate the plan or prove that it was declared in advance.

The exact compact UTF-8 plan is `{"id":"toy-transfer-plan","calibration":"toy-indoor-calibration-r1","margin":1,"maxRange":2,"sites":["toy-indoor","toy-outdoor"]}` (no trailing newline), SHA-256 `c0b2f4448e16bb379eb1f96773b6b58959fd1aadf85ab4d1c21817298d8a7160`.
