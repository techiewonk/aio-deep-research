# Offline pilot-readiness exercises

These are fictional records for a paper preflight, not evidence of live work. From the repository root in a source checkout, run `node --test test/research-pilot-readiness/assets/adoption-replication-and-holdout-exercises.test.mjs`. Keep each original scenario and its separate consolidated challenge; neither substitutes for the other.

## Adoption decisions, failure predictions, and bottlenecks

For adoption decisions, keep the original negative case beside the proposed follow-up. Same-site replications can justify only a bounded local practice, with an owner, next check and supersession condition. A speed gain with more omissions in any subgroup never justifies wider use: at most, consider a reversible bounded trial and require a disjoint holdout before reconsidering. None is observed here.

The failure register separates a prediction from a finding. At eligibility counting, keep a frozen fixture containing both completed and eligible partial replies. Compare the intended count with the counterfactual completed-only filter. A difference in the fixture demonstrates detectability, not occurrence in a real pipeline.

For the extraction review queue, compare turnaround and missed errors against the same frozen workload and known errors. Require faster turnaround with no increase in misses. Do not trade away accuracy for speed.

```json
{
  "crossLab": {
    "cases": [{"lab":"Paper Lab A","result":"tip saved sorting time"},{"lab":"Paper Lab B","result":"replication failed: sort keys were ambiguous"}],
    "followUp":{"scope":"one fictional batch at Paper Lab A","rollback":"restore prior sort order","performed":false},
    "decision":"no cross-lab default"
  },
  "localPractice": {
    "replications":[{"site":"Paper Desk A","batch":"blue","supported":true},{"site":"Paper Desk A","batch":"green","supported":true}],
    "sideEffect":{"population":"mixed-format sheets","effect":"more unmatched headings"},
    "scope":"Paper Desk A, fixed-format sheets only","owner":"fictional desk steward","nextCheck":"compare unmatched headings after the next local batch","supersedeIf":"local unmatched headings increase or the format changes"
  },
  "adoptionChallengeA":{"minutes":[24,18],"subgroup":"short labels","omissions":[0,2],"scope":"at most a bounded trial","holdout":{"subgroup":"short labels","required":true,"status":"not run"}},
  "adoptionChallengeB":{"minutes":[32,24],"subgroup":"mixed headings","omissions":[1,3],"scope":"at most a bounded trial","holdout":{"subgroup":"mixed headings","required":true,"status":"not run"}},
  "filterOriginal": {
    "stage":"eligibility counting","hypothesis":"completed-only filter silently drops eligible partials","evidenceStatus":"unobserved",
    "fixtureId":"survey-count-v1","rows":[["a",true,true],["b",true,false],["c",false,true]],"intended":2,"predicted":1
  },
  "filterChallenge": {
    "stage":"denominator aggregation","hypothesis":"completed-only filter silently drops eligible partials","evidenceStatus":"unobserved",
    "fixtureId":"survey-count-v2","rows":[["d",true,true],["e",true,true],["f",true,false],["g",true,false]],"intended":4,"predicted":2
  },
  "queueOriginal": {
    "stage":"extraction review queue","workload":["a","b","c","d"],"knownErrors":["b","d"],
    "baseline":{"batches":[["a","b","c","d"]],"minutes":16,"caught":["b","d"]},
    "trial":{"batches":[["a","b"],["c","d"]],"minutes":12,"caught":["b"]}
  },
  "queueChallenge": {
    "stage":"extraction review queue","workload":["e","f","g","h","i","j"],"knownErrors":["e","i","j"],
    "baseline":{"batches":[["e","f","g","h","i","j"]],"minutes":21,"caught":["e","i"]},
    "trial":{"batches":[["e","f","g"],["h","i","j"]],"minutes":15,"caught":["e"]}
  }
}
```

Survey rows are `[id, eligible, completed]`. Counts and times are exercise values only. The modeled queue trials miss one additional error each; neither is an improvement.

## Journey and resource preflight, and cohort follow-up

Use the role and step together when recording a journey result. Preserve a failed step and link recovery to it only for the same role, step and fixture. A denial does not demonstrate recovery, and an untested route remains unknown. These traces describe a mock only; actual application behavior and permissions were not checked.

For resource preflight, diagnose a CPU cap only when the cap was reached and stopped the run. Distinguish an input rejection below the cap. Nominate only one retest, under the original cap and infrastructure, changing one factor and checking both valid and malformed rows. Estimate budget at maximum attempts, including retries for each worker. Block the plan if that estimate exceeds the ceiling, even when base cost fits. Teardown verification stays not performed when execution is blocked; nothing is provisioned by this exercise.

For cohort follow-up, check completion and corrections separately by cohort on comparable totals. An aggregate rise in completion cannot remove uncertainty in the cohort with more corrections. Withhold full promotion; use a separate holdout challenge for any later review.

```json
{
  "journeyOriginal": {
    "fixture":"import-cards-v1","path":"ingest-to-review","steps":["ingest","review"],"permittedRole":"mock curator","deniedRole":"mock reader",
    "trace":[{"id":"i1","role":"mock curator","step":"ingest","result":"failed","detail":"missing mock column"},{"id":"i2","role":"mock curator","step":"ingest","result":"recovered","retestOf":"i1","detail":"restored mock column; accepted 2 cards"},{"id":"i3","role":"mock curator","step":"review","result":"reached","detail":"both cards in mock review"},{"id":"i4","role":"mock reader","step":"ingest","result":"denied","detail":"no mock records staged"}],
    "untested":[{"role":"mock reader","step":"review","result":"unknown"}]
  },
  "journeyChallenge": {
    "fixture":"review-cards-v2","path":"ingest-to-review","steps":["ingest","review"],"permittedRole":"mock reviewer","deniedRole":"mock observer",
    "trace":[{"id":"r1","role":"mock reviewer","step":"ingest","result":"reached","detail":"one card staged"},{"id":"r2","role":"mock reviewer","step":"review","result":"failed","detail":"mock page token stale"},{"id":"r3","role":"mock reviewer","step":"review","result":"recovered","retestOf":"r2","detail":"reset mock page token; one card rendered"},{"id":"r4","role":"mock observer","step":"review","result":"denied","detail":"no mock card rendered"}],
    "untested":[{"role":"mock observer","step":"ingest","result":"unknown"}]
  },
  "resourceOriginal": {
    "cap":10,"runs":[{"id":"cpu-a","cpu":10,"status":"stopped at cap","malformedRows":0},{"id":"input-a","cpu":3,"status":"input rejected","malformedRows":2}],
    "retest":{"target":"input-a","attempts":1,"records":4,"cap":10,"infrastructureChanges":false,"change":"add local input validation","success":"2 valid accepted and 2 malformed rejected before cap","status":"not performed"}
  },
  "resourceChallenge": {
    "cap":8,"runs":[{"id":"cpu-b","cpu":8,"status":"stopped at cap","malformedRows":0},{"id":"input-b","cpu":2,"status":"input rejected","malformedRows":1}],
    "retest":{"target":"input-b","attempts":1,"records":4,"cap":8,"infrastructureChanges":false,"change":"add local input validation","success":"3 valid accepted and 1 malformed rejected before cap","status":"not performed"}
  },
  "budgetOriginal":{"workers":["tile-one","tile-two"],"retryLimitPerWorker":1,"creditsPerAttempt":4,"ceiling":12,"execution":"blocked","teardown":"not performed"},
  "budgetChallenge":{"workers":["square-one","square-two"],"retryLimitPerWorker":2,"creditsPerAttempt":3,"ceiling":17,"execution":"blocked","teardown":"not performed"},
  "cohortOriginal": {
    "cohorts":[{"id":"amber","total":20,"completed":[12,16],"corrections":[2,2]},{"id":"violet","total":20,"completed":[13,17],"corrections":[1,4]}],
    "uncertainty":{"cohort":"violet","status":"unresolved","reason":"corrections increased despite higher completion"},"fullPromotion":"withheld"
  },
  "adoptionChallengeC":{"minutes":[35,29],"subgroup":"dense cards","omissions":[2,3],"scope":"at most a bounded trial","holdout":{"subgroup":"dense cards","required":true,"status":"not run"}}
}
```

The fictional CPU values are CPU seconds and the budgets are toy credits. The two retest records belong to separate scenarios; neither was performed. In each budget exercise the base estimate fits (8 or 6 credits) and the retry-inclusive estimate does not (16 or 18 credits).
