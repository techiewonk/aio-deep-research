# research-scientific-schematics references

Worked examples and method guides for the research-scientific-schematics skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="graph-tree-and-pinned-source-views"></a>

## Bounded graph, tree, and source checks

From the checkout root, replay the shared fixture with `node --test test/research-scientific-schematics/scripts/check-graph-tree-and-pinned-source-views.test.mjs`. It uses fictional records and only local JavaScript functions. The checker exports the functions below; import it from `scripts/check-graph-tree-and-pinned-source-views.mjs` under this skill. No input code, renderer, or provider is invoked.

### Graph audit and layout

- `auditGraph({nodes, edges, typePairs, cardinality, forbidCycles, exceptions})` accepts nodes `{id, type}`, directed edges `{id, from, to}`, allowed `[fromType, toType]` pairs, and optional `{type, direction, min, max}` edge-count bounds (`direction` is `in` or `out`). It reports isolated nodes and, by default, one forbidden-cycle finding per cyclic strongly connected component (including single-node self-loops). A cycle instance is its sorted, comma-separated node IDs; illegal-type instances are edge IDs; orphan and cardinality instances are node IDs.
- An exception must name the exact `{rule, instance, reason}` in that audit. Unmatched, duplicate, and undocumented exceptions are rejected. Suppressed findings remain listed separately with their reasons. Review exceptions again when the input changes; a reason is not evidence of approval.
- `networkLayout({nodes, edges, seed})` uses undirected `[from, to]` pairs with no duplicates or self-loops. Nodes with no edge remain in the result. The coordinate algorithm takes two 32-bit words from SHA-256 of the JSON array `[seed, nodeId]`; the layout does not encode adjacency, distance, or measurements. Use degree, not position, to compare connectivity.

### Tree comparison and styled text

`inspectTree(newick)` parses a small Newick subset (unquoted ASCII tip IDs, multifurcations, optional numeric internal support and nonnegative branch lengths, final semicolon). It rejects duplicate tips and unsupported syntax. `compareTrees(a, b)` checks the exact tip set before comparing canonical nontrivial unrooted splits. Sibling swaps do not change the comparison. The styled text retains the supplied display root, sorts siblings by first tip, and annotates support and length without scaling indentation. An absent child branch length appears as `unknown`, not zero. Topology equivalence does not assert equality of support, lengths, or root placement. This is a monochrome text rendering, not a graphical export or a check of another renderer.

### Pinned views and flow locators

Each snapshot is `{revision, components}`, with components `{id, package, path, source}`. Paths are unique relative `.flow` labels, not files the checker opens. `snapshotDigest(components)` hashes the canonical JSON array of `[id, package, path, source]` rows sorted by ID. Record the digest from reviewed input; don't overwrite the expected pin when rechecking a changed snapshot. Locators use a one-based line and a one-based, end-exclusive column range. Keep the snapshot with the output so locators are independently checkable.

`inspectSnapshot` accepts only the following line-oriented notation; it is an inspectable toy language, not a parser for general programming languages or a record of runtime execution. Indentation and blank lines are allowed. Identifiers use lowercase letters, digits and hyphens, starting with a letter.

```text
import shared
if empty rows -> exit
for row in rows -> clean-row
early-return empty -> exit
callback formatter -> display
on-error invalid -> note
call summary -> tally
return-from summary -> result
dynamic selection
```

- `linkedViews({current, proposed, links, states, transitions})` produces linked context and component records plus editable text. A link `{package, component}` must match proposed membership and a `[from, to]` transition must use declared states. Removed components remain in the revision comparison, not in accepted links. Imports to missing components are reported and omitted from the view. Dynamic and callback records retain their locators as `unverified`; they are not drawn as observed edges.
- `reopenedFlow(previous, current)` identifies prior branch claims by component, kind and destination. A changed guard or removed branch reopens that prior claim and includes its old locator and, where available, its new one. It does not certify newly added branches or prove coverage across paths.
- `checkSequence(snapshot, caller, {revision, events})` checks source order and balanced nesting of direct call and return markers in one caller. Claim rows are `{kind, target, path, line}`, with `kind` `call` or `return`; returned evidence retains full spans. This checks the declared source sequence, not runtime order, elapsed time, or callback behavior.

For a reviewed method schematic, keep using `scripts/method-graph.mjs` for editable Mermaid. If adapting the checked view to that format, carry forward the exact revision and accepted dependencies only; keep unresolved relationships and findings beside the schematic, not in its observed edge set.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Bounded graph, tree, and source checks](#graph-tree-and-pinned-source-views)
