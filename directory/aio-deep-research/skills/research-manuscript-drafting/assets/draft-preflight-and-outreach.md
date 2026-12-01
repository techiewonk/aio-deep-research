# Drafting preflight and outreach handoff

Use these checks on local working records before asking for draft or editorial approval. The replay uses fictional records only. It does not appraise evidence, search outside the supplied catalog, compile LaTeX, edit front matter, measure reader comprehension, or clear publication.

## Evidence and manuscript preflight

- **Paired title brief.** Pin the exact held catalog and run the same query across the whole catalog. Report a matched source and mark its candidates `grounded`. If a complete replay returns no match, mark the candidates `brainstorming`; a missing or changed catalog is `unresolved`, not empty. For each pair, check topic, setting and scope in both languages; do not add findings to the title.
- **Review outline.** Start with the appraised, located passages from the existing review-outline and narrative-evidence coverage checks. Use abstract-only entries to document reading coverage, not to support an uninspected mechanism. List blocked claims with their owners. Word any gap as a specific limitation of the held material and carry its locator forward; do not claim the whole literature lacks evidence.
- **Section and figure plan.** Use the existing page plan for the frozen manuscript, claim and evidence pins. For this venue, reserve up to eight of 24 quarter-pages for figures and keep those figures separate from the prose allocations when adding the total. Check each section against its declared allotment even if the total fits. Map each planned figure to an adjudicated claim and its supporting locator; do not draft an unresolved figure or silently drop it.
- **Abstract preview.** Read only the submitted abstract field. Distinguish replacement of a declared placeholder from refinement of existing prose. Check the venue cap, the reviewed primary interval, and the disputed secondary wording separately. Propose wording from the reviewed result that retains the null finding and its interval. The replay uses a whitespace word count for this toy venue and exact reviewed phrases, not a semantic overstatement detector or a front-matter parser. Never write back without exact-revision approval.
- **Fragment merge.** Inventory all active, literal labels in the included fragments with exact file and line positions. The helper takes that inventory, not arbitrary TeX; macro expansion, dynamic includes and compilation are outside its scope. List all locations of a collision as a compile blocker. Keep proposed compression in a separate, nonblocking list and report compilation as `not-run`.
- **Venue profile.** Preserve the permitted extraction scope, exact exemplar revisions, heading boundaries and citation-key counts with their counting denominator. Infer only style guidance. Apply a recorded rule to whole local content blocks and check that claims, values and citation keys are unchanged. On a venue change or a changed exemplar, mark the old profile stale and seek a new scoped record. Keep any outline dissent visible pending actual reviewer input.

## Outreach and release handoff

Build on the existing held-result handoff rather than replacing its audience-fidelity checks. Freeze the result ledger, including the comparison, sample, uncertainty and locator. Map each draft claim and audience question to that ledger. For a question with no supported answer, leave the row open. Keep the audience's question and any needed plain-language definition in the draft, and carry the same evidence limits to the technical version. The local checker uses explicitly reviewed headline dispositions and literal scope/uncertainty strings; it does not judge arbitrary prose or infer consent. For differing observations, name and locate each record, retain its setting, and state that the observations alone do not explain the difference.

Record proposed quotes apart from drafts. Withhold universal or causal headlines and unsigned quotes. For a reused figure, record its exact revision, source locator, proposed alt text and permission status. Keep missing reporting items and an unchecked embargo visible. Pin audience, draft, visual and evidence together for owner review. A change to any of those inputs reopens that review. Review fingerprints are not approvals to distribute; obtain actual scope-specific permission, editorial clearance, and any required human comprehension evidence separately. The replay never sends or releases a draft.

From the checkout root:

```sh
node --test test/research-manuscript-drafting/scripts/check-draft-preflight-and-outreach.test.mjs
```
