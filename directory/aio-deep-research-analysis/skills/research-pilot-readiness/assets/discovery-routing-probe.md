# Discovery routing probe

## Pinned title routing cutoff

Independently verify the supplied discovery plan against its SHA-256 pin. A matching digest neither authenticates the plan nor proves it was declared in advance. In this toy probe, route titles starting with `Workshop: ` to the queue. Declare the 10-of-10 match cutoff and the non-goal of judging eligibility before reviewing outcomes. The nine-of-ten result calls for reshaping the prototype; even reaching ten of ten only keeps it eligible for discovery review, not production use.

The exact compact UTF-8 plan is `{"id":"toy-router-probe","nonGoal":"judging-eligibility","cutoff":10}` (no trailing newline), SHA-256 `4e25e00092a69bfaca79635a728fcf67b3550314a89ded32cb629077493383f9`. The seeded miss is `Workshop: Signs`; defer labels on non-workshop titles are not eligibility judgments.
