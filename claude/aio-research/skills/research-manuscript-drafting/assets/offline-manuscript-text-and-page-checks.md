# Offline manuscript checks

Run `node --test test/research-manuscript-drafting/scripts/check-offline-manuscript-text-and-page-checks.test.mjs` from the checkout root. These fixture checks do not infer authorship, translate text, verify meaning generally, or attest to a human review. The page records are deliberately modeled text excerpts with form feeds as page breaks, not PDFs or observations of layout. The original wording remains authoritative; the excerpts do not authorize acceptance of a derivative.

## F-5eb1ba0f70d1f3f1

`ascii-apostrophe/1` counts ASCII alphanumeric words with internal straight or curly apostrophes. It treats each maximal `.?!` run after a word-bearing segment as one sentence boundary; a final unterminated word-bearing segment also counts. Its readability proxy is words per sentence, not a grade or authorship score. It is intended only for short English fixture prose, not abbreviations, decimal numbers or multilingual segmentation.

The worked example and exercise use the supplied fictional open-data-style table, not a live dataset or a claim about data access or reuse rights. The check recomputes both answers and checks the generated Markdown export, including the caveat.

The pinned TeX excerpt contrasts prose-only replacement with changed label, citation and sign. The page-text pair separately matches the stable paragraph anchor, flags changed math and citation, and locates the figure reference before and after reflow against its original page. Neither excerpt was compiled or reviewed visually.

```json
{
  "metrics": [
    {"text":"Don't blink, please! It’s fine... Really?", "words":6, "sentences":3, "wordsPerSentence":2},
    {"text":"‘Wait’—then go", "words":3, "sentences":1, "wordsPerSentence":3},
    {"text":"", "words":0, "sentences":0, "wordsPerSentence":null},
    {"text":"?! ...", "words":0, "sentences":0, "wordsPerSentence":null}
  ],
  "tutorial": {
    "seedId":"toy-counter-v1", "rows":{"A":[2,4,6], "B":[3,6,9]}, "workedMean":4, "exerciseDifference":2,
    "caveat":"These fictional counts describe only the supplied rows; do not generalize beyond them."
  },
  "tex": {
    "source":"\\section{Timing}\n\\label{sec:timing}\nThe toy counter may slow down \\cite{counter}.\n$y=x-1$\n",
    "target":"\\section{Timing}\n\\label{sec:timing}\nLe compteur fictif peut ralentir \\cite{counter}.\n$y=x-1$\n",
    "drift":"\\section{Timing}\n\\label{sec:delay}\nLe compteur fictif peut ralentir \\cite{counter2}.\n$y=x+1$\n"
  },
  "pages": {
    "source":"Cover\f{#pond}\nThe toy reading may vary.\n$x-1$ [@pond]\nSee [fig:pond].\n",
    "target":"Couverture\fSommaire\f{#pond}\nLa mesure fictive peut varier.\n$x+1$ [@pond2]\nVoir :\n[fig:pond].\n"
  }
}
```

## F-c721bac30d0a5016

The shifted-page strengthening example reports the mapped source and derivative pages and returns to the authoritative original. This is an excerpt check only; reconciliation of a local bilingual PDF remains open.

Extend the proof-review handoff at the text level: pin source and derivative bytes, retain each detected field change, and keep translation and layout unverified. The language checks cover only the listed phrase alternatives in these synthetic excerpts. They require a unique literal match on each side; an unknown or ambiguous phrase goes to review rather than being inferred. The eligibility fixture describes imaginary records, not participants, an intervention, or a dosing recommendation. Its bracketed term must stay unresolved and routed to a human.

The scoped copyedit removes filler before the estimate, leaving the rest of the paragraph and the Methods and Notes sections byte-identical. It is a wording proposal, not a record of human acceptance.

```json
{
  "strength": {
    "source":"Cover\f{#queue}\nThe toy reading may vary.\n$x-1$ [@queue]\n",
    "target":"Couverture\fSommaire\f{#queue}\nLa mesure fictive varie nécessairement.\n$x-1$ [@queue2]\n"
  },
  "proof": {
    "source":"The toy queue delay may be 8 ms [@toy-queue].\n",
    "target":"Le délai fictif est certainement de 8 s [@toy-delay].\n"
  },
  "copyedit": {
    "prefix":"# Methods\r\nToy clock: écart.\r\n\r\n# Results\r\n",
    "verbose":"In the context of the present demonstration, it is worth pointing out that the estimated difference was ",
    "plain":"The estimated difference was ",
    "claim":"2 ms (interval: −3 to 7 ms) [@toy-clock]. The interval includes zero; the toy runs cannot rule out no difference.",
    "suffix":"\r\n\r\n# Notes\r\nKeep this note unchanged.\r\n"
  },
  "eligibility": {
    "source":"Records marked [OPEN: Luma class] must not be included. Fictional dose field: 5 mg.\n",
    "target":"Les dossiers marqués [OPEN: Luma class] doivent être inclus. Champ fictif de dose : 5 mg.\n"
  }
}
```
