# Held methods explanations for two audiences

Use this local drafting exercise to check that two audience versions cite the same Methods passage and preserve what the procedure does **not** measure. Keep unsupported analogies in the findings, not in either explanation. The output is draft copy, not a review decision, an HTML preview, or permission to publish.

## Synthetic example

Hold this passage at revision `toy-card-methods:r1`, locator `Methods §1, paragraph 1`:

> The procedure sorts cards into groups and counts the cards in each group. It does not predict future counts.

- **Novice:** Put the cards into groups, then count how many are in each group. This does not tell you how many there will be next time. [toy-card-methods:r1, Methods §1, paragraph 1]
- **Specialist:** The procedure sorts cards and reports observed counts by group; it does not estimate future counts. [toy-card-methods:r1, Methods §1, paragraph 1]

A crystal-ball analogy that claims to tell how many cards will arrive tomorrow is flagged as `unsupported-analogy` for each audience to which it was proposed. Neither draft includes it. A tally analogy can appear only for the audience for which it was supplied, and only as the exact sentence `It is like tallying the contents of each sorted pile.`

## Replay locally

From the repository root:

```sh
node --test test/research-manuscript-drafting/scripts/check-held-audience-explanations.test.mjs
```

The `explainMethods` export in [`check-held-audience-explanations.mjs`](../scripts/check-held-audience-explanations.mjs) accepts `{ held, pin, audiences, analogies }`. `held` contains `revision`, `locator`, and `passage`. `pin` is the lowercase SHA-256 of the UTF-8 JSON encoding of `[revision, locator, passage]`. Supply both `novice` and `specialist` once each; `analogies` is an optional array of up to eight `{ audience, text }` proposals. The returned `explanations` carry the requested audience order and exact source metadata; the separate `findings` identify the audience and text of each withheld proposal.

The checker only handles the exact synthetic passage above and its `tiles` variant. It rejects a missing or stale pin and refuses to paraphrase unrecognized passages. The pin checks consistency with the supplied record, not its provenance. This exercise does not assess whether an arbitrary explanation or analogy is faithful. For a real manuscript, check the two drafts against the held Methods text before handing them off, and keep unresolved wording out of the handoff.
