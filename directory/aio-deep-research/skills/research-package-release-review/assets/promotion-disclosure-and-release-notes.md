# Local release review checks

Use these checks to rehearse release review with synthetic, in-memory fixtures. A clean result is not release readiness or owner authorization. The helper does not read an archive, traverse a repository, run an evaluation, edit a skill, tag a revision, or publish anything.

From the repository checkout root, run:

```sh
node --test test/research-package-release-review/scripts/check-promotion-disclosure-and-release-notes.test.mjs
```

The helper exports three functions from `../scripts/check-promotion-disclosure-and-release-notes.mjs`:

- `reviewPromotion`: Pass draft instruction bytes, the recorded instruction and dependency digests, and the instruction bytes already extracted from each synthetic build. Replay and frozen validation must pass with nonempty, disjoint item ID lists using the same ID namespace. Fewer trigger misses do not offset a build mismatch. A dependency digest change makes the recorded evidence stale, and a hold preserves the prior digest without changing the skill. The checker compares supplied evidence; it does not authenticate evaluation records or verify that build or dependency inventories are complete.
- `reviewDisclosure`: Pass arrays of synthetic text entries for the current tree, each historical snapshot, and final bundle prose and metadata. The check recognizes only dummy markers of the form `TOY_SECRET_*` and `TOY_LAB_*`, with an uppercase letter, digit, or underscore suffix. Findings report scopes, synthetic revision fingerprints, and zero-based positions, never matched text. The expected final bundle fingerprint is the lowercase SHA-256 of UTF-8 `JSON.stringify(['bundle', prose, metadata])`. Editing prose alone does not clear a metadata hit; rescan both parts against the new expected fingerprint. `fixture-clean` says nothing about undisclosed files, history completeness, or real credentials.
- `reviewReleaseNotes`: Pass an ordered synthetic base-to-head range with revision/parent fingerprints, explicit change kinds, and draft summaries. A disconnected range yields no recommendation. A breaking change requires a major bump even when the range also includes a docs-only edit. A lower proposed bump is flagged; the draft notes retain the source revision for each summary. The checker does not infer change kinds or verify actual commit history.

## Fixture evidence

The test names use prefixes of the exact frozen-packet criteria and distinguish original from consolidated checks. The slot labels below describe what those tests observe, not live release activity.

| Criterion | Original observation | Consolidated observation |
| --- | --- | --- |
| `0d67191c` | Fewer misses with one stale build still withholds the maintenance verdict. | Mismatched instructions hold the receipt despite passing replay. |
| `1ad5c26a` | Dependency-only drift makes passing evidence stale. | Mismatched instructions hold the receipt despite passing replay. |
| `5ba8a067` | Failed frozen validation with passing replay retains the prior digest. | Mismatched instructions hold the receipt despite passing replay. |
| `80177809` | Draft A matches; archive B is rejected. | Even a line-ending change blocks an archive with passing replay. |
| `de742738` | Reusing a frozen item holds eligibility without editing the candidate. | Passing, disjoint trials cannot clear an archive mismatch. |
| `01ca32dd` | One current and one history-only finding remain scoped and redacted; input is unchanged. | Either scope alone blocks fixture readiness without revealing the marker. |
| `5693b012` | Cleaning prose leaves a metadata hold. | Clean prose and metadata only clear the hold at the newly pinned revision. |
| `38a056a2` | Draft notes flag a minor proposal as too low. | The connected breaking-plus-docs range yields a traceable major recommendation. |

Actual archive inspection, validation runs, repository-wide disclosure review, CI, and release authority remain outside this rehearsal.
