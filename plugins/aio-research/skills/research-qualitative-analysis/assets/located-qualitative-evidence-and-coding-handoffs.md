# Evidence-linked qualitative handoffs

Use these handoffs after selecting a qualitative approach and fixing the input revision. They organize evidence and interpretation; they do not adjudicate meaning or establish sampling adequacy. The local replay accepts no live inputs. All sample records, corrections, channels, and reviewer roles in it are fictional.

## Pin the evidence

For each source, keep a stable ID, revision, and unchanged text. A present span has `id`, `revision`, `start`, and `end`: zero-based UTF-16 offsets, start inclusive and end exclusive, against that exact revision. Reject stale revisions and out-of-bounds spans; do not relocate them by searching an edited source. Keep excerpts out of the release when no permitted wording is supplied. An empty field is not a reason to reconstruct a quote.

## Select the handoff

| Handoff | Record | Hold open |
| --- | --- | --- |
| Participant archetype | Link each behavior and goal to interview spans; attach a negating excerpt separately. Mark a profile based on one interview provisional in this fixture. Leave absent demographics blank. | The two-interview fixture threshold is not validation or a prevalence estimate. |
| Archival OCR correction | Record the sampled page number, original transcription span, corrected editorial version and revised span. Count exact place-name tokens on the same sampled pages before and after the correction. | Leave the corpus estimate unset when no extrapolation basis exists. The sample is stipulated, not an OCR or reader observation. |
| Participant journey | Use a single current-state map for discovery, enrollment/intake, and follow-up. Cite reports by channel, including both sides of a cross-channel handoff. Retain contradictory accounts beside the friction; attach a responsible role and an explicit priority to each proposed change. | Leave stages without evidence blank, causes without support unconfirmed, and remedy results unset. Do not infer emotional scores. |
| Corpus classification | Count distinct included IDs once each and count the chosen labels separately. Keep unknown records and disputed records with alternatives visible; alternatives are not chosen labels. | A boundary dispute is not resolved by the tally. |
| Quote ledger | Keep the old quote ID bound to its original version. Add a new ID for the corrected span, mark the old ID superseded by it, and list newly added and superseded IDs separately. | Wordings not explicitly enabled in the supplied fictional fixture remain empty; a status or location is not authorization. |
| Fictional judgment extraction | Treat a repeated case marker as separate mention spans pointing to one reference. Attribute quotation spans to the explicitly named earlier opinion rather than the current judgment. Compare with separate held-out annotations. | The toy markup says nothing about unstructured legal text, legal interpretation, or real citations. |
| Bounded qualitative sampling | Preserve the two frozen query strings and revision, requested versus captured batches, and source span for each code. Keep the contested code uncertain. | Do not treat missing batches as empty or infer population sentiment. The receipt does not run the queries. |
| Coding handoff | Compare the prior assignments with the split codebook. Recode every affected unit by stable ID, retain the contrary interview, and mark the old findings map stale. | Do not infer saturation from recoding or agreement. |
| Behavioral coding worklist | Link suggested task codes to exact text ranges in the supplied fictional capture. Keep conflicting labels on the same range unresolved. | The worklist does not acquire a capture, confirm authorization, or infer actual behavior. |

## Local replay

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-qualitative-analysis/scripts/check-located-qualitative-evidence-and-coding-handoffs.test.mjs
```

The earlier bundle already covers the single-account lost confirmation, missing stage, and unverified remedy. Keep that replay rather than copying the single-account fixture. The shared journey replay here adds the missing enrollment/intake and follow-up distinction, channel evidence, dissent, ownership, and ordering of changes.

```sh
node --test test/research-qualitative-analysis/scripts/check-corpus-lineage-sampling-and-card-sort.test.mjs
```
