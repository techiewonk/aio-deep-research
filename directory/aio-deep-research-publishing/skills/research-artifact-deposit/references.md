# research-artifact-deposit references

Worked examples and method guides for the research-artifact-deposit skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="deposit-packet-preflight"></a>

## Review a synthetic research deposit before handoff

Use this offline review after the [release inventory check](SKILL.md). That check owns exact file digests and keeps non-allowed files out of the verified payload. This review consumes its version 1 receipt shape; it does not open payload files or repeat the digest check. The acceptance fixture uses a modeled receipt based on the existing synthetic inventory, not a new verification of those files.

Call `reviewSyntheticDeposit(packet)` from `skills/research-artifact-deposit/scripts/check-deposit-packet-preflight.mjs`. The packet is a trusted, in-memory record with `kind: synthetic-deposit-review` and `schemaVersion: 1`. Use fictional records only.

| Packet fields | Local check |
| --- | --- |
| `objects`, `manuscript` | Give each object its own ID, version, filename, format, reuse term, access classification, access route, and citation. Reconcile the manuscript statement by object ID; report field differences and flag any controlled object described as unrestricted. |
| `archive` | Keep both manifest rows and their digests. Compare the proposed license to restrictions effective on the review date and bound to an exact version. Record the candidate's relationship to the version of record independently of its rights hold. Compare a snapshot and path to the saved receipt's revision and directory. Mismatches are rejected; missing or ambiguous evidence remains unresolved. |
| `notebook` | Compare page links to attachment IDs and revisions in an authorized local export inventory. List missing links (no matching ID), stale links (wrong revision), duplicate IDs, and orphan attachments separately. Preserve page IDs and versions even when the result is incomplete. |
| `stages` | Keep the modeled Stage 1 acceptance reference, frozen plan ID and digest separate from the Stage 2 revision and deviations. Bind each deviation to the exact frozen plan and reconcile Stage 2 filenames and versions against the existing inventory receipt. Omit controlled payload; retain only metadata explicitly marked as cleared in the input. The local README draft lists citation, format, license or reuse terms, access procedure, and a verified public reproducibility entry point. |
| `metadata` | Compare the canonical target to the supplied preprint and final-article records, and check selected terms by literal whole-term match against the exact digest-pinned abstract. Compare the supplied Dataset JSON-LD identifier, version, and license with the manifest. Do not fetch the context, resolve the DOI, or check a search index. |
| `workbook` | Supply staged, unpacked OOXML text: the workbook part, worksheet parts keyed by workbook relationship ID, and external-link relationship parts keyed by external-reference ID. Review hidden sheet names, defined name labels, validation types and ranges, and external target strings. The limited reader handles the fixture's unprefixed elements and literal attributes. It does not unpack arbitrary `.xlsx` files, resolve package paths, expand entities, evaluate formulas, or follow links. A local inspection list is not a workbook clearance decision. |

The checks are independent review sections. A README draft or a recorded archive match does not clear findings in another section. Keep the handoff pending and resolve hard findings with the appropriate owner before considering a real deposit. No result establishes permission, human approval, live archive resolution, current indexing, publication, or release.

From the checkout root, the packet acceptance fixture is:

```sh
node --test test/research-artifact-deposit/scripts/check-deposit-packet-preflight.test.mjs
```

<a id="synthetic-fixture-index"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Review a synthetic research deposit before handoff](#deposit-packet-preflight)
