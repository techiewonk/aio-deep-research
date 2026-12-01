# Local skill audit: opportunity and instruction review

Use this fixture under `research-skill-audit` to replay the read-only checks for supplied fictional records described in the guides below. Inventory, static findings and modeled outcomes are not evidence that a host loaded the rules or that anyone approved, executed or released a change.

## Triage and regression proposals

See [Regression scoring](catalog-checks-and-opportunity-triage.md#regression-scoring) for the authoring handoff and [Documentation reference QA](read-only-skill-stewardship-checks.md#documentation-reference-qa) for a single stale pointer.

## Inert bundle intake

See [Untrusted intake](read-only-skill-stewardship-checks.md#untrusted-intake) for the inert bundle fixture.

## Applicability and reachability

See [Scoped rule consistency](read-only-skill-stewardship-checks.md#scoped-rule-consistency) for declared applicability and narrow exceptions, and [Reachability follow-up](catalog-checks-and-opportunity-triage.md#reachability-follow-up) for instruction timing.

## Replay

Run from the checkout root:

```sh
node --test test/research-skill-audit/regression-proposals-and-instruction-scope.test.mjs
```

The fixture requires no network, provider, installed skill, or data beyond the checkout. The original packet recorded its replay as not run; any later replay covers only the supplied fictional records.
