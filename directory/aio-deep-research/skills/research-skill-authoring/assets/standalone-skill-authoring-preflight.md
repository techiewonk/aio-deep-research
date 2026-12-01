# Standalone skill authoring preflight

Use this local companion to the [authoring contract](../SKILL.md) before handing a standalone skill to its next reviewer or proposing a catalog entry. Keep the role loadout, linked bundle, source adaptation, interface revision, and catalog promise aligned. Work from supplied records only. A clean preflight is not a permission change, human review, consent, proof of native behavior or performance, or a release decision.

## What to record and check

The companion checker exports five checks for plain JSON-shaped inputs. Each check returns `ok` and an `issues` array with stable codes and the affected records; it does not fix inputs or apply changes. Prepare inventories from the artifacts you intend to hand off. The checker does not parse arbitrary Markdown, interpret policy prose, read registry settings, or discover uncaptured references.

| Check | Input contract | What to do with a finding |
| --- | --- | --- |
| `reviewRole` | `selectedSkills` and `registry` contain exact IDs; `granted` contains exact capability IDs from the supplied permission snapshot; `requests` records `capability` and `requestedBy` (role or hook). Supply `producer` and `reviewer` IDs. | Read back selected skills and existing or not-granted requests. Replace a stale ID, remove unsupported requests, or route signoff to an independent reviewer. Do not alter permissions. |
| `lintBundle` | Name `hub` and its positive integer `hubBudgetBytes`. Each `documents` row gives `path`, exact `body`, and `links` as resolved paths in the inventory. A skill row also has `description`; a governing reference may declare `normative` rule pairs (`id`, `version`). | Resolve missing or ambiguous documents, make duplicate descriptions distinct, complete any `{{ handoff }}` marker, and keep the hub inside its UTF-8 byte budget. If reachable references assert different versions of the same rule, name one canonical version and point to it from the other documents. |
| `inspectAdaptation` | Supply `excerpts` with `sourceId`, `revision`, `excerptId`, `text`, `sha256` (exact UTF-8 excerpt text), and `disposition` (`included` or `excluded`). Supply `drafts` with `id`, `index`, `glossary`, and `decisions`. Each entry has its own `id`, rendered content, and an `anchors` array of source/revision/excerpt triples. Keep any additional provenance or rewrite notes in the same record. | Verify eligible sources and adaptation rights separately. Fix unanchored decisions, missing or changed pins, and sibling entries derived from excluded excerpts. For a recorded review, compare its `bundleDigest` with the current result. A text edit to either draft invalidates the old review; send the revised bundle back for review. A matching digest on a clean bundle marks only a modeled match. |
| `checkTouchedInterface` | Supply `before` and `after` records with `revision` and `fields` (field-name to contract); `examples` give `id`, `revision`, and the fields documented; `regressions` give `revision` and the field names exercised. | If a field is added, removed, or changed, update the worked example and identify a check that exercises that field at the edited revision. A test at the previous revision does not count. Read actual replay evidence separately from this inventory. |
| `preflightCatalog` | The draft has `id`, `triggerCapabilities`, and `acceptanceCapabilities`. The proposal has `id` and `summaryClauses`, each with `capability` and exact `text`; the checker assembles the summary from those clauses. | Tag every promise with its actual capability when preparing the proposal. A matching ID is not enough: each promise needs both a corresponding trigger and acceptance coverage. Narrow the promise or prove the larger scope before proposing the entry. The check compares supplied tags, not free-text meaning. |

For adaptation, include both sibling drafts in one handoff. For example, a fictional inventory handbook can support a chapter index, a glossary definition, and a decision rule about preserving an inventory key. A branch with no source anchor and a sibling quoting the excluded display-label rule both block handoff. After fixing both, keep the matching review record with the exact bundle version. The bundle digest ignores object key order but preserves array order and includes all supplied draft and excerpt fields.

## Replay the local fixture

From the checkout root, run:

```sh
node --test test/research-skill-authoring/standalone-skill-authoring-preflight.test.mjs
```

The single fixture exercises faulty and corrected records. For the worked bibliography case, it reuses the [existing example and exact exception](bibliography-acceptance-near-miss.md). Removing the exception reference breaks activated output correctness without changing activation; false activation on the neighboring wording task changes only the near-miss activation score. Restoring the exact reference and rescoring models the failure-to-retest handoff. All inputs are fictional; this replay uses no real catalog, upstream, model, connectors, or permission changes.
