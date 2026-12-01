# Toy trajectory provenance review

Use this synthetic-only example to review whether an ordering and its plot describe the same run. The paired-difference and randomization renderers already demonstrate source-ledger checks, but their inputs do not declare a trajectory root or observation-level branches. This example follows their ledger-and-plot pattern without feeding trajectory rows to either renderer.

`reviewToyTrajectory({ runId, rootId, observations })` in `scripts/check-toy-trajectory-provenance.mjs` returns `{ ledger, digest, svg }` without reading or writing files. Save the UTF-8 ledger exactly as returned and keep it beside the SVG. The ledger is the exact-value companion: it records the declared root, ordering method, original vectors, branch labels, and computed offsets in plot order. The SVG records the ledger SHA-256 on its outer element and the run, observation, and branch IDs on each point. Use a new run ID when changing the root; the digest also changes when the ledger changes.

The input is 2–16 fictional observations with unique IDs and distinct first coordinates. Each has a declared `branchId` and a two-integer `vector` with values in [-100, 100]. IDs are 1–24 ASCII letters, digits, underscores or hyphens and start with a letter. The root must be an endpoint of the first-coordinate ordering. The method sorts by absolute first-coordinate offset from that endpoint; the second coordinate is retained for provenance but has no effect on rank. Switching endpoints reverses rank without reassigning branches. The horizontal axis displays offsets, not clock time. Branch labels are visible text, not color. This is a toy calculation with no inferred lineages or biological interpretation.

From the checkout root, replay the shared acceptance fixture:

```sh
node --test test/research-statistical-plots/scripts/check-toy-trajectory-provenance.test.mjs
```

The fixture compares both endpoint roots using the same scrambled input. It checks the exact rows, coordinates, run and branch IDs, the ledger digest, input-order independence, and rejection of ambiguous or malformed records. Acceptance replay and visual inspection are pending.
