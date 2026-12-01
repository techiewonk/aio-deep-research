# Replay manuscript transitions, discussion and abstracts

Use this offline replay with fictional room-sign observations. From the repository root run `node --test test/research-manuscript-drafting/study-narrative-and-abstract.test.mjs`. The replay compares supplied, declared records: it does not extract claims from arbitrary prose, validate a scientific conclusion, authenticate a revision or reviewer, or authorize finalization or submission.

## Introduction and discussion

For each introduction transition, identify the first study's result and the follow-up's actual motivation. List the rivals that the second study tested rather than assuming that a follow-up rules out whatever alternative the introduction names. If the first result does not match the rationale locator, leave the rationale link open. If the rival was not tested, remove the exclusion claim and connect the two studies using the observed result and actual question.

For each discussion result, record its locator, the comparable prior work and its stance, and the design limit. Include prespecified null results even when the primary finding is positive. Keep an unmeasured mechanism in a hypothesis field rather than a conclusion, and put an untested prediction in a follow-up field. The crosswalk is an edit proposal; verify the corresponding prose separately.

```json
{
  "transition": {
    "studies": [
      {"id":"E1","locator":"E1/Table 1/turns","observation":"Visitors took fewer wrong turns on color-labeled routes."},
      {"id":"E2","locator":"E2/Protocol/question","testedRivals":[],"motivation":{"result":"E1/Table 1/turns","question":"Does the E1 pattern also appear when routes have more junctions?"}}
    ],
    "draft":{"first":"E1","followUp":"E2","ruledOut":"prior route familiarity","sentence":"Experiment 2 rules out prior route familiarity as an explanation for Experiment 1."}
  },
  "discussion": {
    "evidence": {
      "results":[
        {"locator":"E1/Table 1/turns","role":"primary","outcome":"Fewer wrong turns on color-labeled routes.","priorWork":[{"locator":"Fictional note A/Table 2/turns","stance":"consistent"}],"designLimit":"Route assignment was observational."},
        {"locator":"E1/Table 1/completion","role":"prespecified secondary","outcome":"No clear difference in completion time; the interval included zero.","priorWork":[{"locator":"Fictional note B/Table 3/completion","stance":"conflicting","result":"Shorter completion time with labels."}],"designLimit":"Completion time was recorded in one building only."}
      ],
      "measuredMechanisms":[],
      "testedPredictions":[]
    },
    "draft": {
      "results":[{"locator":"E1/Table 1/turns","priorLocators":["Fictional note A/Table 2/turns"]}],
      "mechanism":{"id":"memory","as":"conclusion","text":"Color labels may help visitors remember route branches."},
      "prediction":{"id":"new-building","as":"result","text":"Test whether the pattern recurs in a different building."}
    }
  }
}
```

## Abstract

Use the existing extractive review for ordered headings, declared body-word limit and exact source excerpts. Extend the replay only where needed:

- For a joint title and abstract revision, keep the design and comparison explicit. For this fixture, replace the causal title and select the pinned observational excerpts together. Derive title and index terms from the same design, comparison and outcome. The checker compares the title to this declared proposal; it is not a general causality detector or keyword generator.
- When the venue workflow requires readiness, pin the exact supplied Method and Experiments text separately. Keep an unresolved component blocking even if its digest matches and all abstract result excerpts pass. If the component changes, record a new pin. The replay also compares each required Method or Experiments excerpt to an exact line in its pinned component. It does not validate the declared method or infer that a component is complete.
- Apply the citation-free rule only for the seeded venue profile. The marker check recognizes `[@key]`, `[1]`, and `\cite{key}`; it is not a citation parser. Match the localized headings and evidence text literally; the replay does not assess translation quality.
- To trim, remove optional excerpts first. Retain the primary result, uncertainty and scope. A candidate within the cap still fails if its units or qualifications do not match the held passage. Body words in the English and Spanish profiles are whitespace-separated tokens, not headings or title. If required excerpts alone exceed the cap, leave the length issue open instead of deleting evidence.

```json
{
  "source": {
    "resultLocator":"Experiments/E1/Table 1/turns",
    "passages":[
      {"locator":"Introduction/1","role":"background","required":true,"en":"We examined wayfinding on color-labeled and plain routes.","es":"Comparamos la orientación en rutas con señales de colores y sin ellas."},
      {"locator":"Method/1","role":"method","required":true,"en":"We observed visitors on existing routes without assigning signage.","es":"Observamos a visitantes en rutas existentes sin asignar la señalización."},
      {"locator":"Experiments/E1/Table 1/turns","role":"result","required":true,"en":"Color-labeled routes averaged 1.2 fewer wrong turns per visit (95% CI: 0.4 to 2.0 fewer).","es":"Las rutas con señales de colores registraron 1,2 giros equivocados menos por visita (IC del 95%: de 0,4 a 2,0 menos)."},
      {"locator":"Discussion/1","role":"limitation","required":true,"en":"The study was observational and limited to one building.","es":"El estudio fue observacional y se limitó a un solo edificio."},
      {"locator":"Conclusion/1","role":"conclusion","required":true,"en":"Color labels were associated with fewer wrong turns on the observed routes.","es":"Las señales de colores se asociaron con menos giros equivocados en las rutas observadas."},
      {"locator":"Method/appendix","role":"method","required":false,"en":"Additional route descriptions cover junction labels, hallway names, building entrances, floor numbering, and evening opening hours."}
    ]
  },
  "metadata": {
    "title":"Color-labeled routes and wrong turns: an observational comparison",
    "indexTerms":["wayfinding","color-labeled routes","wrong turns","observational comparison"],
    "rationale":"The observations compare existing routes without assigning signage; report an association, not a causal effect."
  },
  "components": {
    "Method":{"state":"complete","text":"Method revision M2\nWe observed visitors on existing routes without assigning signage.\nObservamos a visitantes en rutas existentes sin asignar la señalización.\nObservers recorded one route per visit."},
    "Experiments":{"state":"complete","text":"Experiments revision E3, E1/Table 1/turns\nColor-labeled routes averaged 1.2 fewer wrong turns per visit (95% CI: 0.4 to 2.0 fewer).\nLas rutas con señales de colores registraron 1,2 giros equivocados menos por visita (IC del 95%: de 0,4 a 2,0 menos)."}
  },
  "unresolvedMethod":{"state":"unresolved","text":"Method revision M1\nWe observed visitors on existing routes without assigning signage.\nObservamos a visitantes en rutas existentes sin asignar la señalización.\nObserver recording procedure still unspecified."},
  "initialTitle":"Color labels prevent wrong turns",
  "initialConclusion":"Color labels prevent wrong turns in buildings."
}
```
