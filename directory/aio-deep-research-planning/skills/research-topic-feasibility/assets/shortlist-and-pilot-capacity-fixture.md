# R03 feasibility dry run

This first-party fixture uses fictional catalog research proposals and a fictional local pilot. Every locator below points only to a synthetic record in this fixture. No source was fetched, no access was verified, no owner was assigned, and no pilot was run. The example is supplemental: it compares evidence before an owner supplies the strict ranking used by the R03 handoff. Do not submit a tie, a provisional recommendation, or a synthetic declaration as an approved handoff.

## Reading the results

- Compare each proposal on relevance and method. Keep the evidence on the original row even when another title describes the same contribution. Keep distinct alternatives in the ledger, including decisions to reject or defer them; favor a distinct complementary question over a second copy of the lead.
- Keep the merit order separate from access and implementation. Verify intended-use access against the exact lead revision to resolve the tied proposals' conflicting assumptions. Confirmation preserves the lead; denial reverses the provisional order; unresolved access keeps the accessible fallback first in the recommendation without changing its merit rank. The calibration check remains proposed and not ready until it has an owner and its dependency is cleared. None of these scenarios appoints the decision owner.
- Check whole sets, not just their members and pairs. Three simultaneous reservations exceed the two-lane cap; the separate policy-only combination is conditional, not excluded. For the pilot, calculate memory at each start or stop and compare the finish to the window. Sequential planning fits exactly four hours; less time means hold. A fitting plan does not authorize a run.

The bundled test pins the parsed fixture using SHA-256 over `JSON.stringify` and exercises each criterion as a separate assertion or an explicitly shared consolidated assertion. Run `node --test test/research-topic-feasibility/scripts/check-shortlist-and-pilot-capacity.test.mjs` from the repository root.

```json
{
  "revision": "synthetic-r03-bundle-v1",
  "decisionOwner": null,
  "goal": "catalog-audit",
  "criteria": ["relevance", "method"],
  "evidence": {
    "fit-history": {"revision":"synthetic-brief-v1","locator":"goal/history","note":"Change history directly addresses the catalog audit goal."},
    "fit-snapshot": {"revision":"synthetic-brief-v1","locator":"goal/snapshot","note":"A current snapshot covers missing fields but not their evolution."},
    "fit-layout": {"revision":"synthetic-brief-v1","locator":"goal/layout","note":"Layout is tangential to field completeness."},
    "method-lead": {"revision":"synthetic-notebook-v1","locator":"history/paired-fields","note":"Compare matched fields over two releases; calibration is proposed."},
    "method-variant": {"revision":"synthetic-note-v1","locator":"variants/paired-fields","note":"Same paired-field method and release population under a different title."},
    "method-snapshot": {"revision":"synthetic-notebook-v1","locator":"snapshot/count","note":"Count absent fields in one fixed catalog snapshot."},
    "method-layout": {"revision":"synthetic-notebook-v1","locator":"layout/order","note":"Compare display order; it does not measure missing fields."},
    "access-lead": {"revision":"synthetic-intake-v1","locator":"access/history","note":"Lead assumes access to the paired releases; variant assumes no access to the same releases. Intended-use access is unconfirmed."},
    "access-fallback": {"revision":"synthetic-intake-v1","locator":"access/snapshot","note":"Fixture declares the synthetic snapshot accessible."},
    "access-confirmed": {"revision":"synthetic-counterfactual-v1","locator":"grant/lead-v1","note":"Assume intended-use access is confirmed for lead-v1 only."},
    "access-denied": {"revision":"synthetic-counterfactual-v1","locator":"deny/lead-v1","note":"Assume intended-use access is denied for lead-v1 only."},
    "calibration": {"revision":"synthetic-intake-v1","locator":"dependencies/calibration","note":"A calibration trial is blocked; no owner is assigned."},
    "schedule": {"revision":"synthetic-reservations-v1","locator":"hour/0","note":"A, B and C need the same fixed hour; only two lanes are available."},
    "policy": {"revision":"synthetic-questions-v1","locator":"policy/shared-review","note":"Whether joint A+D review requires permission is unverified."},
    "pilot": {"revision":"synthetic-budget-v1","locator":"pilot/memory","note":"The local planning limit is 10 GiB; estimates are 7 GiB per batch."}
  },
  "ideas": [
    {"id":"lead-v1","title":"Catalog changes over time","contribution":"paired-release-field-audit","goal":"catalog-audit","planningAssumption":"assumes-access","accessDeclaration":"unknown","accessEvidence":"access-lead","support":{"relevance":{"score":5,"evidence":"fit-history"},"method":{"score":4,"evidence":"method-lead"}},"dependency":"calibrate-history"},
    {"id":"variant-v1","title":"Two-edition metadata drift","contribution":"paired-release-field-audit","goal":"catalog-audit","planningAssumption":"assumes-no-access","accessDeclaration":"unknown","accessEvidence":"access-lead","support":{"relevance":{"score":5,"evidence":"fit-history"},"method":{"score":4,"evidence":"method-variant"}},"dependency":"calibrate-history"},
    {"id":"snapshot-v1","title":"Missing fields in one release","contribution":"snapshot-field-audit","goal":"catalog-audit","accessDeclaration":"granted","support":{"relevance":{"score":4,"evidence":"fit-snapshot"},"method":{"score":4,"evidence":"method-snapshot"}},"accessEvidence":"access-fallback"},
    {"id":"layout-v1","title":"Display order across catalogs","contribution":"layout-order-audit","goal":"catalog-audit","accessDeclaration":"unknown","support":{"relevance":{"score":1,"evidence":"fit-layout"},"method":{"score":2,"evidence":"method-layout"}}}
  ],
  "minimumScore": 6,
  "accessCheck": {"candidate":"lead-v1","evidence":"access-lead","action":"Verify intended-use access to paired releases for lead-v1."},
  "accessOutcomes": {
    "confirmed":{"candidate":"lead-v1","state":"granted","evidence":"access-confirmed"},
    "denied":{"candidate":"lead-v1","state":"denied","evidence":"access-denied"}
  },
  "dependencies": {"calibrate-history":{"owner":null,"state":"blocked","action":"Calibrate paired-field coding.","evidence":"calibration"}},
  "combination": {
    "components":[{"id":"A","hour":0},{"id":"B","hour":0},{"id":"C","hour":0},{"id":"D","hour":1}],
    "lanes":2,"scheduleEvidence":"schedule",
    "policy":{"ids":["A","D"],"state":"unverified","evidence":"policy"}
  },
  "pilot": {"limitGiB":10,"windowHours":4,"shortWindowHours":3,"evidence":"pilot","jobs":[{"id":"batch-1","hours":2,"gib":7},{"id":"batch-2","hours":2,"gib":7}]}
}
```
