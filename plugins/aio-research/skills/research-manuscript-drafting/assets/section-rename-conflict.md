# Competing section renames

Use this example when two local collaborator exports rename the same section and also edit the same formula. Keep both exports intact. A preview may carry uncontested edits while leaving disputed text at the base; it is not a resolved manuscript or a build approval.

1. Freeze the base and both exports. Keep their exact SHA-256 pins and the pin of the reviewed proposal plan separately from the paths being checked. In the [frozen edit preview](frozen-edit-preview.md), assign export A to `local` and export B to `collaborator`. Anchor both renames to the same section heading and both formula edits to their exact, intersecting byte spans in the base. Each export's proposals must reconstruct that export byte for byte.
2. Run `--inspect`. Record both overlap pairs in the review log. Do not choose a title by export order or assign ownership implicitly. Avery Quinn is the fictional formula reviewer; the assignment is not a decision. Leave section ownership unassigned until the collaborators agree who will decide the title.
3. Selecting both proposals in either pair blocks all preview bytes. Select only `a-labels` and `b-tray` with `--preview` to produce the candidate below at a fresh path. The title and formula remain at their base values; keep both rows open alongside the candidate. A preview without selected conflicts does not mean the source overlaps were resolved.
4. Run the existing `check-manuscript-build.mjs` preflight with the candidate's input directory and manifest. Each old log, render, and pinned review is current only against its own export. Replaying an export's full evidence set against the candidate reports `changed-input` and `stale-output`. Using the candidate manifest instead reports `stale-build-input-binding` and `stale-output`. Retain the old evidence with its own export; do not copy a receipt or rewrite its pins to make it pass. Resolve the open rows first, then check a fresh build, render, and review bound to the resolved bytes. A current build check is not release approval.

## Open review log

| Issue | Competing proposals | Status | Review owner |
| --- | --- | --- | --- |
| Section title | a-title, b-title | open | Unassigned |
| Formula | a-formula, b-formula | open | Avery Quinn |

## Frozen base

~~~~tex
\section{Tile counts}
\label{sec:tiles}
We counted the tiles by row.
\[ S = x + y \]
The samples sat in a tray.
~~~~

## Export A

~~~~tex
\section{Row totals}
\label{sec:tiles}
We counted the labeled tiles by row.
\[ S = 2x + y \]
The samples sat in a tray.
~~~~

## Export B

~~~~tex
\section{Tray inventory}
\label{sec:tiles}
We counted the tiles by row.
\[ S = x + z \]
The samples sat in a shallow tray.
~~~~

## Unresolved candidate

~~~~tex
\section{Tile counts}
\label{sec:tiles}
We counted the labeled tiles by row.
\[ S = x + y \]
The samples sat in a shallow tray.
~~~~

In a full checkout, run `node --test test/research-manuscript-drafting/section-rename-conflict.test.mjs` from the repository root. The test reads the examples as text and uses synthetic recorded build evidence. It does not run TeX, inspect a PDF, or contact a collaboration service.
