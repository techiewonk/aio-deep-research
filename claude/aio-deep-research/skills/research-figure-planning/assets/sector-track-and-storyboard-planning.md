# Sector and storyboard planning checks

These checks produce offline planning evidence for small fictional fixtures. They do not draw a circular plot, render or play a storyboard, establish scientific support beyond the supplied statements, or record human review.

## Check two tracks before planning a circular figure

Pass `checkSectorTracks` a pinned compact JSON record with `basis: "zero-based-half-open"`, three named `sectors` (`id`, `length`), and two named `tracks`. Each track supplies one `intervals` row per sector; the row's `id` is the sector ID. Both tracks must use the same `[start, end)` in each sector. An end equal to the sector length is valid; reject an end beyond that length before attempting alignment. Use the receipt's sector IDs and source digest rather than the position of rows in the input.

## Check a three-scene outline and its caption draft

Pass `checkStoryboard` the pinned plan (`planPin`) and one to three independently pinned source records (`sourcePins`). A pin contains compact JSON `bytes` and their expected `sha256`; retain expected source digests independently of working bytes. The plan names a `primarySha256` and three ordered `scenes`. Each scene has a unique `id`, a planned `[from, to)` in integer seconds, a narration record, and a caption (`text`, `from`, `to`). Sources map excerpt IDs to exact wording under `excerpts`. A narration record carries `sourceSha256`, `excerpt`, and `text`; merely including a citation is not enough if the text differs from the excerpt. Inspect every reported issue; a returned timeline is not a pass by itself.

- **Motion:** A primary `motion` record specifies integer `x0` and `v` for `x(t) = x0 + v*t`. Each frame's `t` is the scene start and its `position` must match the equation. The motion caption carries `t` and `position` and displays `At <t> s: <position> m.` A correctly timed subtitle can still describe the wrong frame.
- **Process:** A primary `order` lists the three step IDs. Each step needs a link to its own excerpt in narration or `frame.statement`. Swapping valid, captioned steps still breaks source order.
- **Comparison and reported result:** Check each narration link independently. A fictional comparison does not support an absolute claim, and an uncited result remains unsupported even when its text matches a frozen excerpt. Check caption ends separately against the enclosing scenes.
- **Derivation:** Add primary `requiredCaveat: { before, excerpt }`, where `before` names the division scene. Put the exact linked nonzero condition in earlier narration or `frame.caveat`. A condition introduced in the division scene itself is too late.

From the repository root, run:

```sh
node --test test/research-figure-planning/sector-and-storyboard-planning-checks.test.mjs
```

## Keep composition observations separate

The existing paired-panel composition fixture already checks stale B and composite receipts, preserved A lineage, and decoded PNG dimensions. Its offline subset can be replayed without invoking a renderer:

```sh
node --test --test-name-pattern 'binds exact ledgers|B-only revision|verifies decoded corresponding' test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs
```

The native placed-PDF width check is separate and is not exercised by that command. Two rendered ledger panels with a local include, and a pinned output-directory build verifying consistent labels across PDF, SVG, and PNG, remain open. Do not substitute the planned width, a digest, or a synthetic receipt for an observed placement or review.
