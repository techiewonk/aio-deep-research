# Protected copyedit and review choices

These independent synthetic examples show how to review a prepared set of copyedits. The findings and reasons are supplied by the editor, not detected by a script. Use the exact line and excerpt to locate each finding in the named revision, and a UTF-8 byte interval for each proposed replacement. Report unresolved questions separately from edits; do not apply an edit merely because it appears in a review.

For an approved candidate, submit a revision-bound `scoped-copyedit-worklist` to [verify-copyedit.mjs](../scripts/verify-copyedit.mjs). The checker verifies declared edits and selected literal tokens, not meaning, glossary intent, TeX reference resolution, or evidence quality. Keep the original snapshot unchanged. For alternatives, show the same before text with each after text and record a decision per option; do not combine overlapping alternatives in a single worklist. For a reversal, confirm the latest candidate still contains the exact approved replacement at its recorded location, restore only that span, and verify against a fresh worklist. Stop for review if the location or revision no longer matches.

The following records use one-based source lines unless the finding explicitly names the `proposal`. An `excerpt` or `before` is an exact, unique substring of that line. Text arrays represent LF-terminated snapshots. All evidence descriptions and citation keys are fictional.

## Glossary and quotation

```json
{
  "id": "glossary-quote",
  "source": ["## Results", "The tray count agreed with the rack tally, which was a separate record, and this happened only on the east bench [@local:bench].", "The observer wrote, \"tray count and rack tally were distinct labels.\""],
  "glossary": {"preferred": "tray count", "alias": "rack tally", "concept": "number of trays; two records on the east bench"},
  "findings": [{"line": 2, "excerpt": "rack tally", "kind": "glossary-alias"}, {"line": 2, "excerpt": "which was a separate record, and this happened", "kind": "tangled-sentence"}],
  "candidate": ["## Results", "Two records of the tray count agreed only on the east bench [@local:bench].", "The observer wrote, \"tray count and rack tally were distinct labels.\""],
  "meaning": {"decision": "equivalent", "relation": "agreement between two records", "scope": "only on the east bench", "evidence": "[@local:bench]"}
}
```

## TeX filler with pinned tokens

```json
{
  "id": "tex-filler",
  "source": ["\\section{Methods}", "The trays were logged.", "\\section{Results}", "It is worth pausing to note this. The log records \\textbf{\\emph{agreement}} \\cite{local:tray}.", "\\begin{equation}", "v = w \\label{eq:tray}", "\\end{equation}", "See \\eqref{eq:tray}."],
  "cut": {"line": 4, "before": "It is worth pausing to note this. ", "after": ""},
  "candidate": ["\\section{Methods}", "The trays were logged.", "\\section{Results}", "The log records \\textbf{\\emph{agreement}} \\cite{local:tray}.", "\\begin{equation}", "v = w \\label{eq:tray}", "\\end{equation}", "See \\eqref{eq:tray}."],
  "pins": [[4, "\\textbf{\\emph{agreement}}"], [4, "\\cite{local:tray}"], [6, "\\label{eq:tray}"], [8, "\\eqref{eq:tray}"]],
  "citationNote": "The prepared tray log entry documents the recorded agreement.",
  "outside": {"line": 2, "before": "The trays were logged.", "after": "We logged the trays."}
}
```

## Placeholder, repeated frame and legitimate wording

```json
{
  "id": "placeholder-frame",
  "source": ["## Results", "[INSERT TRAY COUNT HERE]", "It should be noted that the trays were pale.", "It should be noted that the shelves were dry.", "The observer wrote, \"It should be noted that the rack is full.\"", "Values are reported as median and interquartile range."],
  "findings": [{"line": 2, "excerpt": "[INSERT TRAY COUNT HERE]", "kind": "literal-placeholder"}, {"line": 3, "excerpt": "It should be noted that", "kind": "repeated-frame"}, {"line": 4, "excerpt": "It should be noted that", "kind": "repeated-frame"}],
  "leave": [[5, "\"It should be noted that the rack is full.\"", "verbatim quotation"], [6, "Values are reported as median and interquartile range.", "standard reporting wording"]]
}
```

## Frequency query and repeated opener

```json
{
  "id": "frequency-opener",
  "source": ["## Results", "In the tray log, the gate often jammed during morning checks [@local:gate].", "In the tray log, the gate may have jammed after cleaning [@local:clean]."],
  "findings": [{"line": 2, "excerpt": "often", "kind": "author-query", "query": "How many of the morning checks recorded a jam?"}, {"line": 3, "excerpt": "In the tray log, the gate", "kind": "repeated-opener"}],
  "candidate": ["## Results", "In the tray log, the gate often jammed during morning checks [@local:gate].", "According to the tray log, the gate may have jammed after cleaning [@local:clean]."],
  "pin": "the gate may have jammed after cleaning [@local:clean]"
}
```

## Spelling and unsupported percentage

```json
{
  "id": "spelling-overclaim",
  "source": ["## Results", "Grey trays appeared in the west cabinet only [@local:cabinet].", "The Gray trays were counted by hand."],
  "candidate": ["## Results", "Gray trays appeared in the west cabinet only [@local:cabinet].", "The Gray trays were counted by hand."],
  "proposal": ["## Results", "Gray trays appeared in 90% of cabinets [@local:cabinet].", "The Gray trays were counted by hand."],
  "findings": [{"line": 2, "excerpt": "Grey", "kind": "spelling-variant"}, {"snapshot": "proposal", "line": 2, "excerpt": "90% of cabinets", "kind": "unsupported-percentage", "query": "What numerator, denominator, and source support this percentage?"}],
  "pin": "in the west cabinet only [@local:cabinet]"
}
```

## Typo-only review

```json
{
  "id": "typo-only",
  "source": ["## Results", "The tray was labled amber.", "The new label prevented every counting error."],
  "findings": [{"line": 2, "excerpt": "labled", "kind": "typo", "suggestion": "labeled"}, {"line": 3, "excerpt": "The new label prevented every counting error.", "kind": "unsupported-claim"}]
}
```

## Equation label and figure key

```json
{
  "id": "equation-figure-keys",
  "source": ["\\section{Results}", "v = w \\label{eq:tray}", "See \\eqref{eq:tray} and \\ref{fig:tray}.", "\\caption{Tray counts}\\label{fig:tray}"],
  "proposal": ["\\section{Results}", "v = w \\label{eq:rack}", "See \\eqref{eq:tray} and \\ref{fig:missing}.", "\\caption{Tray counts}\\label{fig:tray}"],
  "findings": [{"snapshot": "proposal", "line": 2, "excerpt": "\\label{eq:rack}", "kind": "changed-equation-label"}, {"snapshot": "proposal", "line": 3, "excerpt": "\\ref{fig:missing}", "kind": "unresolved-figure-key"}],
  "originalPin": [2, "\\label{eq:tray}"],
  "figureInventory": [[4, "\\label{fig:tray}"]]
}
```

## Selected Quarto section

```json
{
  "id": "selected-section",
  "source": ["## Methods {#sec-methods}", "Résumé: The tray was labled amber.", "## Results {#sec-results}", "Résumé: The tray was labled amber.", "## Discussion {#sec-discussion}", "Résumé: The tray was labled amber."],
  "section": {"heading": "## Results {#sec-results}", "next": "## Discussion {#sec-discussion}"},
  "findings": [{"line": 4, "excerpt": "labled", "kind": "typo", "severity": "minor", "start": 112, "end": 118}],
  "untouched": [2, 6]
}
```

## Alternative phrasings

```json
{
  "id": "alternative-phrasings",
  "source": ["## Results", "In the tray log, the cover may have slowed drying [@local:dry]. Trays were stored indoors."],
  "choices": [{"id": "retain-binding", "line": 2, "before": "In the tray log, the cover may have slowed drying [@local:dry]. Trays were stored indoors.", "after": "The tray log suggests that the cover may have slowed drying [@local:dry]. Trays were stored indoors.", "decision": "approved", "reason": "The original hedge and citation remain attached to the claim."}, {"id": "move-citation-drop-hedge", "line": 2, "before": "In the tray log, the cover may have slowed drying [@local:dry]. Trays were stored indoors.", "after": "The tray log shows that the cover slowed drying. Trays were stored indoors [@local:dry].", "decision": "declined", "reason": "The edit drops the hedge and attaches the citation to the next sentence."}],
  "pin": "may have slowed drying [@local:dry]"
}
```

## Exact rejection and restoration

```json
{
  "id": "reject-restore",
  "source": ["## Results", "Résumé: We made a count of the trays.", "Only the east cabinet was open [@local:cabinet]."],
  "choice": {"id": "shorten-count", "line": 2, "before": "made a count of", "after": "counted"},
  "candidate": ["## Results", "Résumé: We counted the trays.", "Only the east cabinet was open [@local:cabinet]."],
  "outside": {"line": 3, "before": "[@local:cabinet]", "after": "[@local:other]"},
  "authorDecision": "declined",
  "restored": ["## Results", "Résumé: We made a count of the trays.", "Only the east cabinet was open [@local:cabinet]."]
}
```
