# research-skill-audit references

Worked examples and method guides for the research-skill-audit skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="catalog-checks-and-opportunity-triage"></a>

## Catalog checks and opportunity triage

Use this optional audit aid when a catalog handoff needs evidence of instruction timing, new findings versus accepted debt, or a decision on recurring work. Start with curated, permitted local records. The helper returns reports in memory; it does not inspect the checkout, change files, approve changes, or activate skills.

From the checkout root, reproduce the synthetic cases with:

```sh
node --test test/research-skill-audit/scripts/check-catalog-and-opportunity-audit.test.mjs
```

### Prepare the inputs

- **Instruction timing:** Supply ordered entry rows with explicit `link` and `action` markers. Supply the curated resources as arrays with one row per source line, marking restrictions with stable IDs. Compare original and repaired routes. A link on the action line is late; only earlier direct links count. Preserve unresolved rows and source line numbers. This is not a Markdown parser or a check of indirect routes.
- **Catalog ratchet:** Supply the artifact inventory, reference IDs and targets, stable text block IDs in canonical-first order, explicit helper candidates, and accepted finding records. Exact block text identifies copies. Match debt by finding kind, ID and applicable target or canonical block, so a changed target is a new finding. Treat unreferenced helper candidates as suspected, not as proof of non-use or an instruction to delete.
- **Authoring handoff:** Supply a pinned revision, a shared failure pattern, the overlapping route and alternative, and redacted handoffs with stable IDs and independently checked fixture IDs. Two different failing fixtures can justify one extension or composition; reruns, one-offs and transient outages do not count. Include the comparison and evidence in the existing authoring handoff. Route a wrong handoff to phase routing and a missing check to artifact verification; retain a transient outage as no-change. For approved intake notes, use a curated proposal key to merge duplicates and preserve each note's source pointer plus any rejection or deferral reason. Verify independence and intake permission before calling the helper; local labels are not authority.

#### Regression scoring

Use `proposeRegression` with supplied fictional summaries for the authoring handoff. Supply the catalog revision, skill SHA-256 digest, failure pattern, existing route and expected regression behavior. Each envelope carries an opaque ID, kind, permission marker and digest. Inspect these fields first; do not access the payload of a denied, mismatched or non-summary record. A fixture permission marker controls fixture intake only; it is not evidence of consent.

Provide sanitized summaries only: fixture ID, pattern, cause and a modeled score (`0` or `1` = failure, `2` = pass). Two distinct failing fixture IDs for the same failure pattern and skill digest justify one extension or composition of existing coverage. A rerun is not independent. Defer unrelated defects, such as a unique typo, and exclude a transient timeout even if it carries the same pattern tag. The proposed regression cites the admitted evidence IDs, fixtures and scores; it is not run or applied.

#### Reachability follow-up

Reuse `checkReachability` on the supplied ordered route and restriction lines. Repeated locations show duplication; a unique restriction still has to be available before the guarded action. Reject a move that places its only link after the action; verify a proposed earlier link against the same guarded action without changing the original route.

### Evidence map

The identifiers below refer to frozen packet `B-1c261d85b49ebf25` (R44, `research-skill-audit`). The checks use first-party synthetic data; no upstream material was inspected or copied. No production route, real catalog baseline, approval, release or activation was verified.

| Fragment / criterion hash prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| F-3941d2dda20e9951 / `d516b2af` | A late resource link moves ahead of the guarded action in the repaired fixture. | The report locates a repeated restriction and unique restrictions by line; the unrelated unlinked rule stays unreachable. |
| F-3941d2dda20e9951 / `2d96c13d` | A new copy is flagged, the accepted copy is debt, and the suspected unused helper is queued for review without deletion. | The new broken reference is a regression and the accepted duplicate remains debt. |
| F-3941d2dda20e9951 / `4e6474db` | Only the new unresolved reference is a regression; the accepted unresolved reference remains debt. | Exact baseline matching retains the old debt but flags a changed target. |
| F-3941d2dda20e9951 / `0e5bec55` | Extension wins over an overlapping alternative only after a different fixture also fails. | Two independent matching fixtures support one extension; the unrelated one-off is deferred. |
| F-8bbc6c82ba8ba437 / `6ad29222` | The no-write report pins a revision and compares an existing route with a new skill using two identified handoffs. | The two fixtures support one extension; the one-off is deferred. |
| F-8bbc6c82ba8ba437 / `6d876ac6` | Two redacted cases support extraction plus audit, rather than a new standalone skill. | The two fixtures support one composition; the unrelated defect is deferred. |
| F-8bbc6c82ba8ba437 / `852635e5` | A wrong handoff and missing verification go to different owners; a transient outage is no-change. | The two independent fixture failures support one extension, with the outage excluded from promotion. |
| F-8bbc6c82ba8ba437 / `9597e0e1` | Four intake notes produce one merged proposal with two source pointers, one explicit rejection and one deferral. | The merged sources trace to two independent failures supporting one extension; the one-off remains deferred. |

<a id="owner-fit-guide-audit"></a>

## Audit a pinned set of skill catalog guides

Use this read-only check during the `research-skill-audit` inspection of dangling resources and readiness (R44). The inputs are a pinned set of guides that accompany a skill catalog, not a site or a repository to crawl. The report is evidence for catalog stewardship, not a sign-off on accessibility. It shares the existing documentation reference check for normalized page and heading targets. Unlike the catalog's restriction-before-action check, this report computes shortest guide-to-guide distances from one entry.

From the checkout root, run `node --test test/research-skill-audit/scripts/check-owner-fit-guide-audit.test.mjs`. The checker takes a caller-supplied revision label, an entry path, and a map of canonical relative `.md` paths to text. It uses only those texts; it does not verify the revision independently or read referenced files. Keep real source identities and revision evidence in the private audit record. In the fictional fixture below, each array element is one guide line, starting at line 1.

- Check ATX heading level jumps and simple inline Markdown links outside code. Group repeat occurrences of the same normalized generic label within a guide and report each occurrence. Use a bounded heading slug convention (lowercase ASCII, spaces replaced with hyphens, punctuation stripped except hyphens and underscores, numeric suffixes for collisions). This is not a CommonMark parser or a general renderer slug implementation. Custom IDs, reference-style links, non-ASCII heading slugs, and complex inline markup are not supported.
- Confirm that a closed Mermaid fence has an evident description signal (`accDescr:` with inline text), or queue the opener for manual review. Reviewers still decide whether the alternative conveys the diagram's meaning. Other diagram formats and surrounding prose are outside the heuristic.
- Resolve same-guide fragments and relative Markdown links against the provided set. A known page can be reachable even if its fragment is broken; report the fragment separately at the link line. An orphan is a supplied guide with no directed path from the entry. External references are marked unchecked; no URLs are fetched. Absolute paths, destinations with queries, and non-Markdown resources are outside this replay.

```json
{
  "revision": "fictional-catalog-guide-set-v1",
  "entry": "index.md",
  "guides": {
    "index.md": [
      "# Guide index",
      "",
      "### Starting points",
      "[Click here]\u0028method.md#method-overview) [Click here]\u0028#starting-points)",
      "[Click here]\u0028https://example.invalid/reading)",
      "[Unavailable local section]\u0028#no-such-section)",
      "[Method details]\u0028method.md#method-overview)",
      "",
      "```mermaid",
      "flowchart LR",
      "  A --> B",
      "```",
      "",
      "```markdown",
      "###### Ignore this heading",
      "[Click here]\u0028orphan.md#unlisted-notes)",
      "```",
      "Example text: `[Unlisted notes]\u0028orphan.md#unlisted-notes)`.",
      "[Domain outside the set]\u0028//example.invalid/orphan.md#unlisted-notes)"
    ],
    "method.md": [
      "# Method overview",
      "[Screening guide]\u0028steps/screening.md#screening)"
    ],
    "steps/screening.md": [
      "# Screening",
      "[Review guide]\u0028../review.md#review)",
      "[Method overview]\u0028../method.md#method-overview)"
    ],
    "review.md": [
      "# Review",
      "[Missing appendix section]\u0028appendix.md#absent-details)",
      "[Review notes]\u0028#review-notes)",
      "## Review notes"
    ],
    "appendix.md": [
      "# Appendix details",
      "[Return to the entry guide]\u0028index.md#guide-index)",
      "~~~mermaid",
      "accDescr: The summary points to the appendix details.",
      "flowchart LR",
      "  A --> B",
      "~~~"
    ],
    "orphan.md": [
      "# Unlisted notes",
      "[Return to the entry guide]\u0028index.md#guide-index)"
    ]
  }
}
```

<a id="read-only-skill-stewardship-checks"></a>

## Read-only skill stewardship checks

Use this companion to `research-skill-audit` in R44 when preparing an improvement for review. The checks take curated records from one scoped audit. They do not traverse host roots, parse arbitrary rule or Markdown files, install skills, or run hooks. Record source revisions and locators privately with the audit inputs. An audit receipt describes those inputs; it is not a runtime observation or authorization.

| Check | Inputs and interpretation |
|---|---|
| Documentation parity | Supply the README count and pinned catalog IDs with revision and locator. Only compare counts at the same revision. For a startup claim, require a boolean record from an isolated observation of that claim at the same revision; leave a prior-revision record unverified. `matches-record` means the input record agrees, not that this checker ran a hook. |
| <a id="scoped-rule-consistency"></a>Scoped rule consistency | Supply scalar setting values, named scope sets and source locations. A conflict requires the same setting, different values and a nonempty scope intersection; report both locations. No wildcard, precedence, or YAML interpretation. For the separate fictional applicability check, `reviewInstructions` accepts explicitly supplied lines in the fixture syntax `setting = value`, normalized relative paths and a complete highest-to-lowest file order. Each rule covers descendants of its file's directory. Compare only supplied target paths, retaining the line locations of conflicts and out-of-scope rules. Review a supplied one-line replacement as an unapplied diff. The hypothetical precedence check does not test host behavior. For fictional standards records, `reviewStandard` uses an explicitly narrower directory and generated-file markers: only files both within that directory and marked as generated qualify for the exception. Report unsupported exemption claims and list missing index entries by path without inferring their contents. |
| Skill dependency graph | Supply unique skill IDs and explicitly declared calls with origin locators. Keep unresolved targets on edges, not in the catalog. An isolate has neither inbound resolved calls nor any outbound declaration; prose mentions are not declarations. |
| Revision reconciliation | Keep upstream, locally adopted, and installed versions in separate records. Request an input and observable expectation for an adopted-revision follow-up. Activation stays unobserved. |
| Runbook handoff | Supply step locators, observable outcome text, and failure branches with locators, owner and escalation condition. Flag missing text; a complete field is not evidence that the step is effective. |
| Inventory and name conflicts | Supply roots in explicit highest-first order and distinguish local, unavailable and session-only roots. Group local entries by exact declared ID. Include origin, path and digest for the winner and shadows. Compare a previous winner digest only for the same ID, root and path. Visibility, enablement and invocation are separate. |
| <a id="untrusted-intake"></a>Untrusted intake | Supply pinned baseline and proposed scope summaries, provenance state and resource readability from read-only review. Report scope expansion by count and location without repeating text or scope values. Unresolved provenance, unreadable resources or expansion require manual review; neither that outcome nor a clean record grants approval. For the inert bundle fixture, reuse `reviewIntake` with supplied baseline and proposal pins, declared scopes and resource statuses. Record the out-of-scope permission at the manifest and the unreadable resource at its own path. Keep the bundle in manual review; a metadata receipt does not grant clearance. Do not read inaccessible content, run the bundle or install it. |
| Fit shortlist | Normalize supplied descriptions to exact artifact labels and concrete access requirements. Rank accessible options first, then exact artifact match, then supplied order. Return exact-fit and missing-access fields as the reasons. Do not discover or install anything. |
| Procedure worklist | Supply a date, copy and note revisions, and a nominated owner and canonical path. Reconcile alternate copies before reviewing retirement of dated obsolete notes. The nomination is a proposal; nothing is moved or deleted. |
| <a id="documentation-reference-qa"></a>Documentation reference QA | Supply source locators and pre-normalized page/anchor pairs from a pinned checkout. Report a local replacement only if it exists in the same heading index. Compare before/after records to ensure existing valid references remain intact. External availability is unchecked. Route a single stale pointer here. Propose a verified page/anchor replacement without editing the guide or creating a competing skill. |

The baseline catalog audit already handles reachability, broken resource references, duplicate blocks and opportunity triage. These checks add document assertion parity, scope intersections, declared-call edges, read-only inventory reconciliation and handoff receipts rather than replacing those baseline checks.

From the checkout root, run the shared fictional fixture with `node --test test/research-skill-audit/scripts/check-documentation-inventory-and-rule-scope.test.mjs`. Passing it would exercise the local comparison logic only. It would not establish live host behavior, activation, installed state or external availability. Keep those observations open until independently supported at the applicable revision.

<a id="regression-proposals-and-instruction-scope"></a>

## Local skill audit: opportunity and instruction review

Use this fixture under `research-skill-audit` to replay the read-only checks for supplied fictional records described in the guides below. Inventory, static findings and modeled outcomes are not evidence that a host loaded the rules or that anyone approved, executed or released a change.

### Triage and regression proposals

See [Regression scoring](#regression-scoring) for the authoring handoff and [Documentation reference QA](#documentation-reference-qa) for a single stale pointer.

### Inert bundle intake

See [Untrusted intake](#untrusted-intake) for the inert bundle fixture.

### Applicability and reachability

See [Scoped rule consistency](#scoped-rule-consistency) for declared applicability and narrow exceptions, and [Reachability follow-up](#reachability-follow-up) for instruction timing.

### Replay

Run from the checkout root:

```sh
node --test test/research-skill-audit/regression-proposals-and-instruction-scope.test.mjs
```

The fixture requires no network, provider, installed skill, or data beyond the checkout. The original packet recorded its replay as not run; any later replay covers only the supplied fictional records.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Catalog checks and opportunity triage](#catalog-checks-and-opportunity-triage)
- [Read-only skill stewardship checks](#read-only-skill-stewardship-checks)
- [Local skill audit: opportunity and instruction review](#regression-proposals-and-instruction-scope) — The fixture's methods are in the two guides above: catalog triage covers regression scoring and instruction timing; stewardship covers inert intake, scoped rules and stale references. From the checkout root, run `node --test test/research-skill-audit/regression-proposals-and-instruction-scope.test.mjs`.
- [Audit a pinned set of skill catalog guides](#owner-fit-guide-audit)
