# Reconcile synthetic scholarly authorities

Keep a person's public identifier match, author acknowledgment, and affiliation evidence separate. A matching name or title does not bind a work to an author. The [local replay helpers](../scripts/check-scholarly-work-author-organization-identity.mjs) use only supplied fictional records and do not read or change any account, registry, or profile.

## Keep work candidates until both anchors agree

Call `resolveCandidateWorks(profiles, works)` with profiles `{ profileId, name, affiliations }` and works `{ workId, title, candidates, evidence }`. Use stable `synthetic-profile:` keys in `candidates`. Each dated affiliation is `{ month, orgId, locator }`; use `YYYY-MM`, a `synthetic-org:` key, and a locator in held evidence. A work's `evidence` is `null` until a source provides the candidate profile key and dated affiliation; when held, supply `{ profileId, affiliation, locator }`.

The helper files a work under one profile only when that profile has exactly one organization for the evidence month, the organization matches, and no other candidate claims that organization that month. Without those anchors the original work and its candidate list remain in `unresolved`; neither profile lists it. This projection is for candidate reconciliation, not export. For export require a separate exact-pair review using the [same-name author and work binding replay](same-name-author-work-binding.md), which retains conflicting dated claims and exports only approved pairs.

## Add the author identity preflight to a local submission review

Freeze the author metadata as UTF-8 `JSON.stringify(record) + '\n'` with a single LF and no BOM. Give `checkAuthorPreflight(metadataBytes, confirmations)` these version-1 records:

- `authors`: `{ authorId, profileId, name, claimedOrcid }`. Keep homonyms in distinct author and profile rows.
- `publicRecords`: `{ orcid, profileId, name, publicAffiliation }`. Use `publicAffiliation: null` for an omitted field, including a private field not visible in the supplied projection. It means unknown, not absent or disproved.
- `confirmations` (separate from the metadata bytes): `{ authorId, orcid, metadataSha256, locator }` from held acknowledgments. The SHA-256 binds the exact metadata bytes for the whole candidate, including author order and identifier claims. Never refresh it without a new acknowledgment. Omit receipts that do not exist.

Use `synthetic-author:`, `synthetic-profile:`, and `synthetic-orcid:` keys. `publicMatch` compares both the profile key and name for the claimed ID. A receipt can be `current` but still leave authorship unconfirmed if the public record does not match. Conversely, a public match without a current receipt does not confirm the byline. A metadata revision stales the prior confirmations, even those for unchanged author rows. Preserve the mismatched claim for review rather than transferring it to a homonym or silently replacing it.

Include the frozen metadata digest in the submission candidate manifest and declare `author-identity-preflight` in the review checklist and receipt worklist's required IDs. Retain the preflight output and pin its bytes as `evidenceSha256`; explicitly mark this receipt `incomplete` when the result is `author-review-pending`. Only `author-confirmations-current` is eligible for `passed` at this gate. Bind the receipt to the candidate and checklist digests as in the regular submission receipt flow. A current preflight does not approve a release, verify the affiliation, or authorize submission; the other required checks and owner decision still apply. This is a separately invoked local step, not a default extension to the packaging CLI.

## Reconcile organization aliases with locality and date

Call `reconcileOrganization({ name, city, month }, catalog)` with rows `{ orgId, name, city, locator, aliases }`. An alias `{ name, from, through, locator }` applies only within its inclusive month range and in the catalog row's city. Match exact names and cities; return the evidence locator and whether the match used a current label or a dated alias. An unsupported locality or conflicting evidence stays unresolved; never borrow the other city's identifier. Keep the original claim alongside the result.

The helpers accept at most 16 rows per list and the author snapshot is capped at 16 KiB. Run the two focused checkout replays with `node --test test/research-bibliography-management/scripts/check-scholarly-work-author-organization-identity.test.mjs test/research-bibliography-management/scripts/check-same-name-author-work-binding.test.mjs`. They do not contact live ORCID or organization registries, establish real authorship, or perform a submission.
