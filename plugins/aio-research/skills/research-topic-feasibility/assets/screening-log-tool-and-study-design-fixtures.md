# Synthetic feasibility review: screening-log tools and study designs

This is a local worked example, not a real interview, tool verification, market assessment, or pilot. The fixture's `verified` features refer only to the scripted synthetic inspection. Each record ID is local to revision `mock-screening-v1`. The companion checker interprets only these record types; it does not open references, perform tasks, or execute a study. A valid result is not authorization to proceed.

For the tool brief, distinguish inspected features, observed behavior, interview needs, and convenience comments. Keep the untested feature separate from the unmet export need. A per-tool factual comparison is possible without a comparative claim about unmet needs or positioning. Compare task observations only under the same protocol; the proposed behavioral check uses that protocol and a provisional time limit. Use quoted costs against the toy cap, not to override the behavioral requirement. Leave purchasing intent, population prevalence, and claimed adoption unverified.

For the scenario matrix, assess impact and uncertainty independently. A directional recruitment risk can have known high impact while its uncertainty rating is unknown. Attach matching evidence to each supported axis independently; leave absent evidence visible as unknown. For the study ledger, merge only duplicate versions, retain original source IDs and superseded versions, and carry the local near-match's population change into the proposed experiments and judgments. In this example, `proceed-to-proposed-pilot` is a synthetic selection decision, not a pilot run or real-world readiness claim.

```json
{
  "revision": "mock-screening-v1",
  "toolReview": {
    "tools": [
      {"id":"quill","verifiedFeatures":["preview","csv-export"],"inspection":"INS-Q","quote":"COST-Q"},
      {"id":"leaf","verifiedFeatures":["preview","csv-export","offline-cache"],"inspection":"INS-L","quote":"COST-L"}
    ],
    "cap": 40,
    "needs": [
      {"id":"N-EXPORT","actor":"screening assistant","interview":"I-1","priority":"high","feature":"csv-export","task":"transfer","barrier":"CSV omits exclusion reasons","workaround":"retypes exclusion reasons into the audit sheet"},
      {"id":"N-PREVIEW","actor":"review lead","interview":"I-2","priority":"normal","feature":"preview","task":"preview"},
      {"id":"N-OFFLINE","actor":"remote reviewer","interview":"I-3","priority":"normal","feature":"offline-cache","task":"offline"}
    ],
    "protocol": {"id":"P-TRANSFER","task":"transfer","sample":"same 12 synthetic decisions","role":"screening assistant","environment":"same desktop and spreadsheet template","requiredField":"exclusion reason","expectedReasons":12,"maxSeconds":90},
    "observations": [
      {"id":"O-Q","tool":"quill","task":"transfer","protocol":"P-TRANSFER","retainedReasons":0,"expectedReasons":12,"seconds":120},
      {"id":"O-L","tool":"leaf","task":"transfer","protocol":"P-TRANSFER","retainedReasons":0,"expectedReasons":12,"seconds":115},
      {"id":"O-P","tool":"quill","task":"preview","passed":true}
    ],
    "complaints": [{"id":"I-1","tool":"quill","need":"N-EXPORT"}],
    "convenienceComments": [{"id":"C-1","text":"I would try this"},{"id":"C-2","text":"Looks handy"}],
    "adoptionClaim": {"source":"CLAIM-1","text":"Review teams have adopted the tools"}
  },
  "scenarioReview": {
    "drivers": [
      {"id":"cost","impact":{"rating":"high","evidence":"CAP-IMPACT"},"uncertainty":{"rating":"low","evidence":"COST-Q"}},
      {"id":"recruitment","impact":{"rating":"high","evidence":"RECRUIT-IMPACT"},"uncertainty":{"rating":"high","evidence":null}},
      {"id":"room","impact":{"rating":"low","evidence":"ROOM-IMPACT"},"uncertainty":{"rating":"low","evidence":null}}
    ]
  },
  "shortlistReview": {
    "proposals": [
      {"idea":"paired-review","version":1,"source":"IDEA-1","population":"trained screeners","design":"paired tool crossover","dependency":"calibration","interest":"high","novelty":"overlap","feasibility":"plausible"},
      {"idea":"paired-review","version":2,"source":"IDEA-2","population":"first-time screeners","design":"paired tool crossover","dependency":"calibration","interest":"high","novelty":"distinct population; provisional","feasibility":"constrained"},
      {"idea":"paired-review","version":2,"source":"IDEA-3","population":"first-time screeners","design":"paired tool crossover","dependency":"calibration","interest":"high","novelty":"distinct population; provisional","feasibility":"constrained"},
      {"idea":"archived-audit","version":1,"source":"IDEA-4","population":"archived synthetic records","design":"blinded audit","dependency":"archive completeness","interest":"medium","novelty":"distinct design; provisional","feasibility":"plausible"}
    ],
    "searchRefinement": {"id":"SEARCH-1","idea":"paired-review","from":1,"to":2,"matchedPopulation":"trained screeners","coverage":"one synthetic near match; not exhaustive"},
    "checks": [
      {"idea":"paired-review","version":2,"dependency":"calibration","owner":null,"evidence":"CAL-FAIL","threshold":0.8},
      {"idea":"archived-audit","version":1,"dependency":"archive completeness","owner":"audit lead","evidence":"ARCH-PASS","threshold":1}
    ]
  },
  "evidence": {
    "COST-Q":{"amount":35,"driver":"cost","axis":"uncertainty","rating":"low","basis":"fixed synthetic quote"},
    "COST-L":{"amount":45,"basis":"fixed synthetic quote"},
    "CAP-IMPACT":{"driver":"cost","axis":"impact","rating":"high","basis":"price over cap removes a tool from consideration"},
    "RECRUIT-IMPACT":{"driver":"recruitment","axis":"impact","rating":"high","basis":"no participants means no paired study; no recruitment estimate available"},
    "ROOM-IMPACT":{"driver":"room","axis":"impact","rating":"low","basis":"either synthetic room has the same setup; availability not assessed"},
    "CAL-FAIL":{"idea":"paired-review","version":2,"dependency":"calibration","metric":"agreement fraction on 10 mock records","value":0.5},
    "ARCH-PASS":{"idea":"archived-audit","version":1,"dependency":"archive completeness","metric":"fraction with required fields on 12 mock records","value":1}
  }
}
```
