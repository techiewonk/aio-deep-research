# Frozen plant pathway evidence replay

This local fixture uses fictional plant identifiers and pathway membership labels. It checks statistical reporting over supplied metadata, not biological activity, live identifier resolution, or a real pathway catalog. No network access or separate runtime opt-in is needed.

From the checkout root, with Node.js:

```sh
node --test test/research-statistical-analysis/scripts/check-owner-fit-held-enrichment.test.mjs
```

The report separates distinct submitted IDs that have a mapping from unmapped IDs. Mapped IDs outside the background are still mapped, but are not eligible. Multiple aliases of the same eligible canonical ID contribute only one canonical ID to the analysis.

The six eligible IDs and two unmapped IDs meet the shared minimum coverage of 75%. For each of the three supplied pathways the report retains the overlap count, raw upper-tail p-value and Holm-adjusted p-value. The first row has raw p = 1/924 and adjusted p = 3/924; the no-overlap row stays in the family. Each input revision is reported with the SHA-256 of its serialized record. A changed background produces a different family digest even if its revision label is unchanged. Below the coverage threshold, counts and planned pathways remain visible, but no p-values are reported.

The [existing enrichment audit](../scripts/check-enrichment-provenance.mjs) supplies the mapping, coverage gate, input digests and inference. The [report adapter](../scripts/check-owner-fit-held-enrichment.mjs) adds reconciled counts and pathway table columns without changing the analysis.

```json
{
  "list": {
    "revision": "plant-list-r1",
    "ids": ["label-a", "label-b", "label-c", "label-d", "label-e", "label-f", "label-x", "label-y"]
  },
  "mapping": {
    "revision": "plant-map-r1",
    "aliases": {"label-a": "plant-a", "label-b": "plant-b", "label-c": "plant-c", "label-d": "plant-d", "label-e": "plant-e", "label-f": "plant-f"}
  },
  "library": {
    "revision": "plant-pathways-r1",
    "terms": {
      "pathway-one": ["plant-a", "plant-b", "plant-c", "plant-d", "plant-e", "plant-f"],
      "pathway-two": ["plant-a"],
      "pathway-three": ["plant-g"]
    }
  },
  "background": {
    "revision": "plant-background-r1",
    "ids": ["plant-a", "plant-b", "plant-c", "plant-d", "plant-e", "plant-f", "plant-g", "plant-h", "plant-i", "plant-j", "plant-k", "plant-l"]
  }
}
```

## Additional fictional report fixtures

The frozen [two-family coverage and adjustment receipt](reference-pinned-analysis.md#enrichment-audit), [annotation receipt](incident-enrichment-and-count-projections.md), and [separate reference-family display receipt](catalog-score-and-regional-replays.md) retain their original inputs. The annotation checks a separate catalog lineage; the display receipt keeps universes separate and does not mark a withheld family as zero. These links are for statistical reporting on invented labels, not biological interpretation or a real catalog check.
