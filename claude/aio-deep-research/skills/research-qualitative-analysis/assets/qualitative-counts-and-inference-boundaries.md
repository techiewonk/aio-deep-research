# Qualitative evidence boundary checks

Run the shared fictional replay from the checkout root with Node.js 22 or later:

```sh
node --test test/research-qualitative-analysis/scripts/check-qualitative-counts-and-inference-boundaries.test.mjs
```

This fixture exercises record handling only. It is not evidence of actual human coding or adjudication, recorded speech, consent, a tool change, or an observed remedy outcome. Matrix confidence labels describe corroboration in this fixture, not agreement or statistical confidence.

- **Theme matrix:** Fix eligibility before counting. Preserve excerpt-to-cluster ancestry and independent coding records. Keep pending adjudication separate; do not count a disputed assignment unless resolved by the chosen method. Count distinct eligible participants by segment and stance. Put single-support themes outside group findings and keep inferred needs out of both observed stance counts. A participant may contribute to both stances if the excerpts warrant it; do not add the stance counts to estimate participant coverage.
- **Transcript:** Report complete timestamp and speaker-label coverage separately from their joint coverage. Compare valid intervals as half-open ranges. Withhold shares when any turn lacks either field, when intervals overlap (no allocation rule in this fixture), or when total usable duration is zero. A speaker change alone does not start a new topic or establish approval. Ground only the declared distinct work proposal in exact turns of the pinned revision.
- **Encoded letters:** Resolve counted mentions to literal half-open character spans of the pinned transcription. Keep uncertain readings visible in the inclusive tally and rerun the same directional count rule excluding them. The fixture compares mentions of two encoded entities, not original spellings or historical frequency.
- **Friction and opportunity:** Count a repetition code at most once per eligible interaction and release only the aggregate. A passage where the pattern could have appeared but did not is a negative case; a passage without a chance to observe it is not. Do not infer personal traits.
- **Interpretive provenance:** Missing exact memo provenance blocks drafting a claim. A traceable memo does not establish applicability elsewhere. On a reflexive theme split, retain the prior memo and contrary case and enumerate the affected claims and relationships. Do not gate reflexive interpretation on coder agreement.
- **Adoption:** Keep same-job incidents distinct when their switching triggers differ. A feature request or statement of willingness is not a switch; a single documented switch does not prove a general adoption criterion.
- **Feedback:** Reuse the distinct-reporter, conflict, severity and single-change design checks in `node --test test/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.test.mjs test/research-qualitative-analysis/feedback-scope-and-followup-evidence.test.mjs`. Route a restricted-content marker separately without carrying the content into usability triage. A missing or incomparable follow-up leaves a usability remedy pending; equal rates in a comparable **counterfactual** illustrate a reopen decision without claiming any observed fix or no-improvement result.

## Fictional records, revision 1

The matrix contains five modeled interviews; south has only one eligible interview. The two disputed labels illustrate the handoff shape, not a human decision. The fourth excerpt duplicates the same participant's words. Seconds in the transcript are invented. Letter offsets use JavaScript string indices; the input contains only ASCII.

```qualitative-boundaries-v1
{
  "participants": [
    {"id":"p1","segment":"north","eligible":true},{"id":"p2","segment":"north","eligible":true},
    {"id":"p3","segment":"south","eligible":true},{"id":"p4","segment":"south","eligible":false},{"id":"p5","segment":"south","eligible":false}
  ],
  "excerpts": [
    {"id":"e1","participant":"p1","text":"The room was hard to find.","cluster":"locations","stance":"support"},
    {"id":"e2","participant":"p1","text":"The door has no sign.","cluster":"locations","stance":"support"},
    {"id":"e3","participant":"p1","text":"I looked twice for the door.","cluster":"locations","stance":"support"},
    {"id":"e4","participant":"p1","text":"The room was hard to find.","cluster":"locations","stance":"support"},
    {"id":"e5","participant":"p2","text":"I had to ask which room.","cluster":"locations","stance":"support"},
    {"id":"e6","participant":"p3","text":"I found the room directly.","cluster":"locations","stance":"contrary"},
    {"id":"e7","participant":"p1","text":"The bell rang loudly when I entered.","cluster":"bell","stance":"support"},
    {"id":"e8","participant":"p4","text":"The room was hard to find.","cluster":"locations","stance":"support"}
  ],
  "clusters":{"locations":"find-room","bell":"entry-noise"},
  "coding":{"unit":"e2","ratings":[["coder-a","locations"],["coder-b","signage"]],"adjudication":null},
  "inferredNeeds":[{"theme":"find-room","hypothesis":"A printed map might help.","basis":["e1","e5"]}],
  "transcript":{"revision":"meeting/1","turns":[
    {"id":"t1","speaker":"a","start":0,"end":4,"topic":"supplies","text":"How many folders remain?"},
    {"id":"t2","speaker":"b","start":3,"end":6,"topic":"supplies","text":"We have a dozen folders."},
    {"id":"t3","speaker":null,"start":7,"end":null,"topic":"signage","text":"Could we draft a sign for the room?"},
    {"id":"t4","speaker":"a","start":8,"end":10,"topic":"signage","text":"A first draft could go on the notice board."}
  ],"proposal":{"revision":"meeting/1","topic":"signage","from":"t3","to":"t4"}},
  "letters":{"revision":"letters/1","texts":{"l1":"Fern and fern.","l2":"Reed, maybe reed."},"mentions":[
    {"letter":"l1","start":0,"end":4,"text":"Fern","entity":"fern","uncertain":false},
    {"letter":"l1","start":9,"end":13,"text":"fern","entity":"fern","uncertain":false},
    {"letter":"l2","start":0,"end":4,"text":"Reed","entity":"reed","uncertain":false},
    {"letter":"l2","start":12,"end":16,"text":"reed","entity":"reed","uncertain":true}
  ]},
  "interactions":[
    {"id":"i1","eligible":true,"events":["folder-request","folder-request","folder-request"]},
    {"id":"i2","eligible":true,"events":["folder-request","folder-request"]},
    {"id":"i3","eligible":true,"events":["folder-request","format-request"]},
    {"id":"i4","eligible":true,"events":["format-request"]},
    {"id":"i5","eligible":true,"events":[]}
  ],
  "opportunities":[{"id":"o1","opportunity":true,"observed":false},{"id":"o2","opportunity":false,"observed":null}],
  "interpretation":{
    "memos":[{"revision":"memo/1","scope":"reading-room","themes":["navigation"]},{"revision":"memo/2","scope":"reading-room","themes":["room-discovery","door-marking"]}],
    "claims":[{"id":"c1","memo":"memo/1","theme":"navigation"},{"id":"c2","memo":"memo/missing","theme":"navigation"},{"id":"c3","memo":"memo/1","theme":"other"}],
    "relationships":[{"id":"r1","ends":["navigation","arrival"]},{"id":"r2","ends":["noise","arrival"]}],
    "split":{"prior":"memo/1","next":"memo/2","old":"navigation","new":["room-discovery","door-marking"],"contrary":"e6"},
    "outsideScopeEvidence":null
  },
  "episodes":[
    {"id":"a1","kind":"incident","job":"reopen a catalog","trigger":"export could not be reproduced","alternative":"dated paper snapshot","switched":true},
    {"id":"a2","kind":"incident","job":"reopen a catalog","trigger":"second copy required duplicate entry","alternative":"shared index cards","switched":false},
    {"id":"a3","kind":"request","job":"reopen a catalog","feature":"one-button copy","willingness":"hypothetical"}
  ],
  "feedback":{"routes":[{"kind":"restricted-scope"},{"kind":"usability"}],"causeHypothesis":"missing setup label","change":"label-only",
    "baseline":{"version":"v1","basis":"first setup attempts","eligible":8,"failures":4},
    "observedFollowup":null,"counterfactual":{"version":"v2","basis":"first setup attempts","change":"label-only","eligible":10,"failures":5}}
}
```
