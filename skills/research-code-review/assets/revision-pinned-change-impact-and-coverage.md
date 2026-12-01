# Revision-bound change review

Use the skill's exact-byte review receipt and `research-code-testing` fixture contract for observed checks. This extension answers four questions that a passing check alone does not answer: which consumers were reached, what the static inventory could not resolve, whether a binding rule lost its test, and whether a stacked slice was compared to the intended predecessor. Keep source attribution in the private audit. The checkout fixture uses fictional classroom summaries only.

## Inventory and changed interfaces

- Pin the inventory to a revision and record the path, language and exact location for each item. Distinguish a manifest-declared entry from one inferred from a code guard or invocation. Do not use an inferred entry as proof that anyone runs it.
- Write directed `consumer -> dependency` edges with an evidence location and resolution kind: verified internal, verified external reference (not a claim about the installed package), or unresolved. Report cycles on verified internal edges only. Keep computed and dynamic references in an unresolved list with their origin; no edge to a guessed target.
- Compare base and head. For each changed interface, record both identities and the precision of the comparison. A resolved symbol rename can be paired by evidence; a file-only change with no symbols is not proof of zero callers. Mark its possible consumers unknown and require manual disposition.
- Walk verified reverse edges to find direct and transitive consumers, including unchanged commands, notebooks, data exports and published outputs; list plausible-but-uninspected consumers separately. Keep paths, compatibility expectations and review depth (for example, a shared weighting change calls for independent checks on both affected tables). Keep a pinned reason when ruling a candidate out; an inaccessible notebook is not ruled out. For a public helper with an external caller but no internal callers, retain compatibility until migration is verified; removal is a separate decision.

## Coverage and invariant decisions

- Use the same pinned input and assertion on the intended base and head. Record assertion failure on base, pass on head and the separate final suite outcome, with command and evidence references. An execution error is not proof the assertion caught the defect.
- Join observations to each specific consumer and revision, not just the diff. Give each consumer its own disposition (verified, unrun, inaccessible, hypothesis, or excluded with pinned evidence). Record incompatible rollback inputs separately from forward coverage. A passing direct caller, candidate package check or green suite does not close a required downstream check that it never exercised. Carry blockers into the delivery summary.
- Compare still-binding protocol rules and return contracts to actual assertions, including skipped and weakened checks. Block if the only exclusion assertion is skipped or if a changed return type has no active type assertion. A value-only assertion or unrelated passing suite is not a replacement.

## Stacked changes

For slice B after A, pin A's accepted head as the intended base of B and pin B's head. Compare the exact snapshots against the declared scope of B. Reject a receipt against the original base, even if B is present: enumerate any A changes it replays. Reissue against A before closing B; do not borrow A's checks as B evidence.

From the repository root in a checkout, run `node --test test/research-code-review/scripts/check-revision-pinned-change-impact-and-coverage.test.mjs`. The replay uses in-memory snapshots and assertable calculations; it does not run a native CLI, notebook, export compatibility check, figure, package pipeline, or external action. Its green result applies only to the fixture.
