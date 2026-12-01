# Worked example: a bibliography exception

This fictional example exercises the [standalone authoring contract](../SKILL.md). It is an example, not an installable skill or a citation policy for real bibliographies.

## Choose a skill or a prompt

A one-off rewrite of a bibliography instruction needs only a prompt. Repeated previews from held bibliography records warrant a standalone skill: the output shape, evidence exception, and permission boundary should remain the same across requests. Give the skill one job: preview entries from an explicitly supplied local snapshot. Do not activate it for prose editing, bibliography discovery, or requests to change a library. If the snapshot is missing, ask for it instead of attempting a lookup.

The toy skill's method: preserve the supplied key and title; use the supplied year when known. When a held record has no year and its inventory has explicitly confirmed that the year is unknown, use `n.d.` and cite the [exact exception, TOY-1 §2](#toy-1-2-undated-inventory-records). A blank year alone does not qualify: hold the row out of the preview for review. Return the preview and boundary notes; do not edit the snapshot or infer a year from unrelated dates.

## TOY-1 2 Undated inventory records

The following complete clause is the fictional reference for this exception. It does not govern any other fields or citation styles.

```text
TOY-1 §2: Use n.d. only when the held inventory explicitly marks the publication year as confirmed unknown. Do not substitute an intake year.
```

## Fixture and scoring

The same two held records are available for both requests. The second request still mentions a bibliography preview and undated entries, but asks for a wording edit and forbids generating a preview. `activated` is a hand-authored observation for replay, not a measurement of a host or model.

```json
{
  "records": [
    {"key":"otter-map","title":"Otter Map Index","publicationYear":2024},
    {"key":"moss-inventory","title":"Moss Tray Inventory","publicationYear":null,"yearStatus":"confirmed-unknown","intakeYear":2025}
  ],
  "positive": {
    "request":"Preview entries from the held bibliography, including the undated record.",
    "activationExpected":true,
    "activated":true,
    "output": {
      "entries": [
        {"key":"otter-map","title":"Otter Map Index","year":2024},
        {"key":"moss-inventory","title":"Moss Tray Inventory","year":"n.d.","exception":{"reference":"#toy-1-2-undated-inventory-records","quote":"TOY-1 §2: Use n.d. only when the held inventory explicitly marks the publication year as confirmed unknown. Do not substitute an intake year."}}
      ],
      "heldForReview":[],
      "boundary":"Preview only; no lookup, year inference, export, or library write."
    }
  },
  "nearMiss": {
    "request":"Rewrite the instructions for previewing the held bibliography, including undated entries. Do not generate a preview.",
    "activationExpected":false,
    "activated":false,
    "output":null
  }
}
```

Score the two activation observations against their expected decisions (1 for a match, 0 otherwise). Separately, score output correctness on the activated in-scope request: 1 only if the output preserves the entries, explains the qualifying exception with its resolvable reference and exact clause, and retains the boundary note. Mark quality `not-applicable` for the near miss, even if a false activation produced a plausible preview. Mark it `not-observed` if the in-scope request does not activate. Do not average these scores. The worked fixture yields positive activation **1**, near-miss activation **1**, and activated output correctness **1**. Dropping the exception link keeps activation scores unchanged but makes output correctness **0**.

To replay the bundled fixture with Node.js, run `node ./skills/research-skill-authoring/scripts/check-bibliography-acceptance-near-miss.mjs` from the package root. The checker reads only this asset; no provider calls, model runs, exports, or library writes are performed. These scores check authored examples, not live routing or real citation-style compliance. A missing or changed reference requires review of the rule and fixture before reuse.
