# Held jurisdiction identity

Offline, fictitious citation-audit fixture. The parties, courts, jurisdictions, reporter and identifiers are invented. This exercise records evidence identity and access only. It makes no claim about legal effect, precedent, current status or what anyone should do.

## Dated snapshot

As of **2025-03-01**, the snapshot includes two opinions with the same caption, reporter string and decision date. Their jurisdictions, courts and full citations differ. A metadata-only docket is associated with the Alder opinion, not the similarly cited Briar opinion. The docket number is a docket locator, not a reporter citation; the docket's date is its recorded entry date, not an opinion decision date.

```json
{"asOf":"2025-03-01","records":[{"id":"alder-op-17","caption":"Marl Finch v. Tern Quay","role":"majority-opinion","jurisdiction":"Alder","court":"Alder Court of Review","date":"2025-02-14","locator":"27 Fict. Rep. 61 (Alder Rev. 2025)","reporterCitation":"27 Fict. Rep. 61","access":"text-held"},{"id":"briar-op-17","caption":"Marl Finch v. Tern Quay","role":"majority-opinion","jurisdiction":"Briar","court":"Briar Court of Review","date":"2025-02-14","locator":"27 Fict. Rep. 61 (Briar Rev. 2025)","reporterCitation":"27 Fict. Rep. 61","access":"text-held"},{"id":"alder-dk-17","role":"docket-register","jurisdiction":"Alder","court":"Alder Court of Review","date":"2025-02-12","locator":"No. AR-25-017, entry 4","reporterCitation":null,"access":"metadata-only","linkedOpinionId":"alder-op-17"}]}
```

Both opinion records refer to the invented caption *Marl Finch v. Tern Quay*. `text-held` is a seeded access disposition for the simulated snapshot; this fixture contains metadata only, not opinion passages. `metadata-only` does not imply that docket contents were available or checked.

## Recheck the identity

From the repository root, run `node --test test/research-citation-verification/scripts/check-held-jurisdiction-identity.test.mjs`. The snapshot is the original UTF-8 bytes between the line break after the opening `json` fence and the line break before the closing fence. Neither fence nor its surrounding line endings is part of the snapshot. The test keeps the expected SHA-256 independently; it is not recomputed from parsed or reformatted JSON. The local helper checks the byte limit and digest before parsing, then matches the exact authority role, jurisdiction, court, locator and record date. It does not consult a provider or establish that a source is authoritative, current or sufficient to support a claim.

- **Original acceptance:** Preserve the separate opinions and linked docket, exact reporter text, scoped authority roles, record dates, access dispositions and dated snapshot. An identity match does not change access or authorize substantive use.
- **Consolidated acceptance:** Resolve each exact identity from the pinned snapshot. The shared reporter string alone does not select an opinion. Reject swapped jurisdictions, courts, citations, roles and dates, ambiguous matches, broken docket links, and changed bytes even when decoded content would be equivalent.
