# Qualitative evidence replays

Run `node --test test/research-qualitative-analysis/scripts/check-qualitative-replay-and-rival-readings.test.mjs` from the checkout root. The checker reads only the embedded fictional corpus. It does not recruit readers, collect exports, fit topics, establish permission, or produce scientific evidence.

- **Switching:** Start with the goal, tool and incident, not the requested feature. Tie abandonment triggers to reported use followed by stopping. Keep non-adoption and feature suggestions separate, as in the [adoption boundary](qualitative-counts-and-inference-boundaries.md); the adoption criterion is untested without a supporting incident. Replacing the toy episode with real evidence is outside this replay.
- **Text transforms:** Record the raw revision, language tag and transform version. Declare the lexical distinctions before comparing transform outputs. A collision within a language is a loss even if the resulting token remains searchable.
- **Interview:** Match the prompt and quotation to the exact permitted transcript line. Keep unanswered prompts null. Label the barrier and workaround as statements from that line; give an inferred goal its own status and a question that could disconfirm it.
- **Sampling:** Count canonical thread IDs, not captures or likes. Keep saved coverage windows, aliases, eligible denominators and the cap visible. A failed query, disabled comments and inaccessible replies do not supply evidence of neutral sentiment. `null` metrics are withheld or unavailable, not measured zeroes.
- **Text-analysis routes:** For discovery, compare declared topic IDs using an explicit crosswalk and preserve representative locators. Compare seed and topic-count variants separately; if a topic is absent its association is not estimable in that run. Measurement uses paired reference codes, and held-out prediction requires separate predictions, labels and a metric. These supplied assignments and reference labels are fictional; neither human agreement nor predictive performance was measured.
- **Framing and recoding:** Link repeated wording, sparse concerns and the alternative reading to exact passages. Frequency is not a measure of importance. Before promoting a split, pin an actual owner decision to the new codebook version; stage all units coded with the split label for recoding, including contrary evidence. Flag the old map stale for the proposed version; do not label the new map current before review and recoding.
- **Set comparison:** Keep anchors and tie handling explicit. Compare the same conjunction and outcome under both thresholds. Keep contradictory configurations rather than assigning a majority outcome; the table lists observed configurations only and no result relies on a logical remainder.
- **Feedback triage:** Reuse `node --test test/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.test.mjs` for channel identity, version separation, conflicting evidence and a version-specific proposed check. It does not establish prevalence or verify a remedy.

```qualitative-replay-v1
{
  "revision": "fictional-qualitative/1",
  "switching": {
    "goal": "Keep track of lending notes", "proposedCriterion": "Offline editing would motivate adoption",
    "records": [
      {"id":"switch:1","kind":"episode","used":true,"stopped":true,"trigger":"duplicate notes after sync","text":"I used the index for lending notes, then quit when sync made duplicates."},
      {"id":"switch:2","kind":"episode","used":true,"stopped":true,"trigger":"no keyboard export","text":"I used the index for lending notes, then quit when keyboard export was unavailable."},
      {"id":"switch:3","kind":"request","text":"Could the index support offline editing?"},
      {"id":"switch:4","kind":"episode","used":false,"stopped":false,"text":"I considered the index but stayed with my notebook."}
    ]
  },
  "normalization": {
    "languageTagsVersion":"declared-language/1",
    "rows":[["tokens:1","es","sí"],["tokens:2","es","si"],["tokens:3","fr","où"],["tokens:4","fr","ou"]],
    "contrasts":[["tokens:1","tokens:2","affirmation versus condition"],["tokens:3","tokens:4","place versus disjunction"]]
  },
  "interview": {
    "lines":[["interview:2","Q1",true,"The menu was out of reach, so I wrote the code on paper."],["interview:4","Q3",false,"I found another way."]],
    "prompts":[["Q1","What got in the way and what did you do?"],["Q2","Would you use the index again?"]],
    "answers":[["Q1","interview:2","The menu was out of reach, so I wrote the code on paper."],["Q1","interview:2","I always preferred paper."],["Q3","interview:4","I found another way."],["Q2","interview:2","The menu was out of reach, so I wrote the code on paper."]],
    "brief":{"barrier":"The menu was out of reach","workaround":"I wrote the code on paper","inferredGoal":"Keep the code available later","followUp":"What did you expect to do with the paper code?"}
  },
  "social": {
    "cap":4,
    "queries":[["forum","lending index","2030-01-01","2030-01-07","saved",3],["video","loan tracker","2030-01-04","2030-01-09","saved",3],["video","index notes","2030-01-01","2030-01-03","failed",null]],
    "captures":[
      {"id":"capture:1","query":0,"date":"2030-01-04","parent":"forum:a","thread":"origin:a","likes":300,"replies":"inaccessible","comment":"The index needed a keyboard route."},
      {"id":"capture:2","query":1,"date":"2030-01-05","parent":"video:b","thread":"origin:a","likes":null,"replies":"saved","comment":"The index needed a keyboard route."},
      {"id":"capture:3","query":1,"date":"2030-01-06","parent":"video:c","thread":"origin:a","likes":0,"replies":"saved","comment":"The index needed a keyboard route."},
      {"id":"capture:4","query":0,"date":"2030-01-06","parent":"forum:d","thread":"origin:d","likes":1,"replies":"saved","comment":"The index made finding a kit easier."}
    ],
    "unavailable":[{"query":1,"parent":"video:e","reason":"comments unavailable"}]
  },
  "textRoutes": {
    "corpus":[["survey:1","desk","The shelf label was easy to read."],["survey:2","desk","The shelf label helped."],["survey:3","desk","Keyboard navigation stopped."],["survey:4","remote","I could read the shelf label."],["survey:5","remote","The code was convenient."],["survey:6","remote","I used a paper note."]],
    "runs":[
      {"seed":3,"k":2,"topics":[["a","labels",["survey:1","survey:2","survey:4"]],["b","access",["survey:3"]]]},
      {"seed":8,"k":2,"topics":[["d","labels",["survey:1","survey:2","survey:4"]],["c","workarounds",["survey:3","survey:6"]]]},
      {"seed":3,"k":3,"topics":[["g","labels",["survey:1","survey:2","survey:4"]],["h","workarounds",["survey:6"]],["i","convenience",["survey:5"]]]}
    ],
    "measurement":[["measure:1","access","access"],["measure:2","access","other"],["measure:3","other","access"],["measure:4","other","access"]],
    "heldOut":[["held-out:1","access"],["held-out:2","other"]]
  },
  "framing": {
    "passages":[["memo:1","efficiency","Save time at the lending desk."],["memo:2","efficiency","Fewer steps per kit."],["memo:3","efficiency","Cut pickup time."],["memo:4","access","The shortcut leaves the menu out of reach."]],
    "decision":"Describe efficiency as recurring language, not the most consequential concern.",
    "rival":"Fewer steps may be an access benefit for some routes even if the shortcut excludes others."
  },
  "coding": {
    "old":"codes/1","proposed":"codes/2","ownerReview":null,"split":["access",["navigation","reach"]],
    "units":[["coding:1","access",false,"I could not leave the menu."],["coding:2","access",true,"The menu was easy to reach."],["coding:3","efficiency",false,"Pickup took one step."]],
    "mapVersion":"codes/1"
  },
  "qca": {
    "cases":[["set:1",8,8,1],["set:2",7,7,0],["set:3",5,8,1],["set:4",9,3,1],["set:5",2,2,0]],
    "primary":[6,6],"sensitivity":[5,6]
  }
}
```
