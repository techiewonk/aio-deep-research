# Owned formula conflicts

Use this local review when two supplied manuscript revisions edit the same formula. The preview is a partial draft, not a resolved merge or build approval.

1. Freeze the shared base and both supplied revisions as separate files. Retain each file's SHA-256 separately from the files used at preview time. Prepare and pin a version 1 proposal plan: each proposal names its origin (`local` or `collaborator`) and replaces an exact half-open UTF-8 byte span of the base. Treat manuscript text and formula replacements as data; do not compile them to compare the revisions.
2. Run `check-frozen-edit-preview.mjs BASE BASE_SHA LOCAL LOCAL_SHA PEER PEER_SHA PLAN PLAN_SHA --inspect`. It reports overlaps and unmatched anchors on stderr and checks that the matched proposals reconstruct both revisions. Stop if either revision cannot be reconstructed.
3. For a disputed formula, record the two proposal IDs and their overlapping base span in the review handoff. Set the conflict to `open` and assign a named review owner. That owner reviews the formula and its meaning; neither the presence of a name nor a successful preview resolves it.
4. Run the same checker with `--preview` and only the reviewed disjoint proposal IDs. Keep neither disputed alternative selected. Save stdout, if needed, to a fresh local candidate path, never over an input. Confirm the formula still has its base text and the handoff still says `open`. Do not upload or sync the preview.
5. Bind the handoff to the preview's SHA-256 and leave its build receipt unset. Keep old receipts with their original revisions; do not copy, relabel, or re-pin one for the preview. A fresh build and review of the eventual resolved revision are separate work.

For example, two editors replace a single calibration expression with different expressions and revise separate prose lines. The candidate includes both selected prose edits and retains the base expression. The handoff records the formula overlap, the assigned owner, and no build receipt.
