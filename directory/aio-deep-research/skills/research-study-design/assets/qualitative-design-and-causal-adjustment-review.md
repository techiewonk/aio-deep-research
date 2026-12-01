# Synthetic study design checks

These records describe imaginary workshops and task desks. They are design examples, not human evidence, approvals, or completed searches. From the repository root, run `node --test test/research-study-design/scripts/check-qualitative-design-and-causal-adjustment-review.test.mjs`.

## Qualitative design and trustworthiness

Use phenomenology for the meaning of a lived experience; keep a reflexive memo and trace each interpretation to the account it came from. Use grounded theory to explain a process; compare incidents and inspect cases that challenge each emerging category. These are different checks on different interpretations, not a universal agreement statistic. The participatory alternative is eligible for consideration only with both participant access and an interpretation role; that eligibility does not establish permissions.

The pilot's two accounts disagree about why the same feature matters. The revised prompt separates starting from restarting; the codebook similarly splits a broad barrier code. Carry the contradictory account into interpretation rather than folding it into the repeated account.

## Researcher-confirmed empirical specification

If the archived baseline cannot be obtained, preserve the causal question as a hypothesis and ask whether a post-only summary is useful. The confirmation candidate below is scoped to that descriptive surrogate and its deviation; the synthetic review records are not actual approvals. Hold any discovery intent without an explicit synthetic review entry. A handoff lists only permitted intents and never runs them.

## Total-effect adjustment review

The estimand is the total effect of displaying a cue (`X`) on restart time (`Y`) in the toy desks. Compare the two graph revisions before reusing the planned controls. Both contain the pre-exposure workload path `X <- C -> Y` and the mediated route `X -> M -> Y`. Revision 1 treats `R` as a baseline setting; revision 2 corrects the assumed timing and treats it as a review flag affected by cue display and unmeasured task difficulty `U`. Conditioning on `R` in revision 2 would open `X -> R <- U -> Y`. Within that toy graph, keep `C` and exclude `M` and `R`; this is not an effect estimate or a signed-off adjustment decision. The proposed timing audit has no observed result.

```qualitative-design-and-causal-adjustment-review
{
  "qualitative": {
    "questions": [
      {"id":"experience","aim":"lived-experience","text":"What is it like to restart a puzzle after an interruption?"},
      {"id":"process","aim":"theory-building","text":"How do puzzle solvers develop a routine for resuming after interruptions?"}
    ],
    "participatory": {"participantAccess":true,"interpretationRole":false},
    "quotes": [
      {"id":"q1","participant":"toy-a","locator":"A:1","stance":"supports","text":"The cue helps me restart."},
      {"id":"q2","participant":"toy-a","locator":"A:2","stance":"supports","text":"I look for the cue after a break."},
      {"id":"q3","participant":"toy-a","locator":"A:3","stance":"supports","text":"The cue tells me where to resume."},
      {"id":"q4","participant":"toy-a","locator":"A:4","stance":"supports","text":"Without the cue I have to reconstruct my place."},
      {"id":"q5","participant":"toy-a","locator":"A:5","stance":"supports","text":"On the next puzzle it helped me resume again."},
      {"id":"q6","participant":"toy-b","locator":"B:1","stance":"contrary","text":"It helped me start, but it got in the way when I came back."}
    ],
    "pilot": {
      "question":"experience",
      "prompt":{"id":"p1","revision":"guide-r1","text":"How did the cue help?"},
      "responses":["q1","q6"],
      "revision":{"id":"p1","revision":"guide-r2","trigger":"q6","text":"What difference, if any, did the cue make when you started and when you resumed?"},
      "codebook":{"before":"codes-r1: cue as facilitator","after":"codes-r2: separate initial cue use from resumption barriers","trigger":"q6"}
    }
  },
  "empirical": {
    "hypothesis":"A cue reduces restart time relative to no cue.",
    "intendedSource":"archived desk panel with baseline restart times",
    "pretreatmentCount":0,
    "surrogate":{"source":"post-only toy desk log","rows":[{"desk":"toy-east","minutes":6},{"desk":"toy-west","minutes":9}]},
    "unknowns":["baseline desk differences","change over time"],
    "review":{"revision":"spec-r2","scope":"descriptive-post-only","source":"post-only toy desk log","deviation":"Archived baseline unavailable; substitute observed post-only desk times."},
    "discovery": {
      "questions": [
        {"id":"observed","text":"What restart times did the two desks log after cue rollout?","needs":"surrogate"},
        {"id":"effect","text":"How much did the cue change restart time?","needs":"pretreatment"}
      ],
      "intents": [
        {"id":"background","question":"observed","kind":"literature","query":"Reporting post-only restart-time logs"},
        {"id":"archive","question":"effect","kind":"dataset","query":"Archived baseline restart-time desk panel"}
      ],
      "review":{"revision":"spec-r2","allowed":[{"id":"background","question":"observed","kind":"literature","query":"Reporting post-only restart-time logs"}]}
    }
  },
  "adjustment": {
    "estimand":"toy-desk total effect of X on Y",
    "previous": {"revision":"graph-r1","edges":[["C","X"],["C","Y"],["X","M"],["M","Y"],["R","X"],["R","Y"],["U","Y"]]},
    "current": {"revision":"graph-r2","edges":[["C","X"],["C","Y"],["X","M"],["M","Y"],["X","R"],["U","R"],["U","Y"]]},
    "priorDecision":{"graphRevision":"graph-r1","controls":["C","R"]}
  }
}
```
