# Held record provenance

Use permitted, pinned fictional records. Record identity, version, locator, scope, and caller-supplied interpretation separately. A match establishes only what the retained record says, not real authority, authenticity, scientific support, or permission to act. Keep upstream provenance in private audit records, not in shipped receipts.

## Archival copies and editions

Retain the finding-aid handle, custody sequence, and independently located earliest and latest possible dates for a later copy. Keep an undated copy undated: these bounds do not date the original event or authenticate it. Cite diplomatic and modernized versions separately. Tie derived terminology to the generator revision and modernized passage, with a link back to the diplomatic passage; it is not direct historical attestation. Declare comparison windows and their surviving-record inventories. An uncovered year is not negative evidence, and different survival constrains frequency comparisons. Flag later terms in earlier windows only on the supplied attestation boundary. The [chronology fixture](held-timeline-identity-and-export-receipts.md#compare-timelines-without-filling-gaps) supplies a second example of the same inventory and bounds rule.

## Dated authority

For fictional provisions use zero-padded ISO dates, the exact jurisdiction and pinned revision, and an effective start inclusive/end exclusive. Keep amended text, adverse records bound to the exact revision, and inaccessible records separately located. If the ledger finds no unique effective provision, leave it unknown. A previously controlling or persuasive opinion cannot fill a coverage gap. The [chronology fixture](held-timeline-identity-and-export-receipts.md#compare-timelines-without-filling-gaps) applies this rule before and after an amendment.

In the held authority map, join docket, opinion, and citation entries only by supplied stable IDs and use the fixture's declared court relationships. Quote exact holdings separately from summaries. Record documented vacatur only within the opinion-to-assessment window and retain the locator; other treatment may stay unknown and a missing opinion is unavailable. These receipts do not assess actual authority or applicability.

## Identity and property receipts

Match exact stable IDs within a pinned cache/release. Retain all candidates for a shared alias until a disambiguating key is supplied; the role-and-alias fixture normalizes only ASCII case and spaces. Distinguish no match in the supplied index, missing property on a current record, a stale record, and an unavailable record. A cached availability assertion is not current confirmation. Each property observation retains endpoint ID and definition, value, unit, measured/derived type, source date, release and exact locator. Deduplicate IDs, not dated rows or endpoints; equal values do not establish equivalence.

Keep guideline, annotation, and label roles separate even for a shared field key. Compare exact `field: value` lines and route literal disagreement to review, not a semantic contradiction. A derived annotation links back through `derivedFrom` but is not a label assertion. Withdrawn labels stay historical and cannot establish a current claim; a missing current pair assertion stays unknown. The examples do not verify real reference snapshots or clinical fidelity.

## Identity and relation receipts

- **Outgoing snapshot edges:** On pinned four-column TSV, select exactly one node by type and label. Node rows contain marker, ID, type and label; edge rows contain marker, source ID, edge type and destination ID. Return only permitted outgoing types with exact line and digest. Do not traverse or infer edges.
- **Term candidates:** Keep raw row, candidate IDs and locators against the pinned vocabulary and study index. Confirm only a unique candidate with explicit source identity and a retained study link. A sole unconfirmed candidate is tentative; multiple stay ambiguous. Malformed is not a well-formed no-match. Retain exact mention and context in zero-based, end-exclusive UTF-16 units. Abstain when context does not resolve identity; a negated mention does not establish presence.
- **Copy independence:** Retain each copy's parent, own locator and known root group. Within each hypothesis, only directly anchored originals contribute, once each; copies and unknown lineage add no independent count. Keep competing hypotheses open.
- **Supplied relations:** Keep distinct definition IDs and their exact locators. Divergent quotes may flag a potential conflict, not prove a contradiction. Retain supplied predicates, endpoints and asserted, negated or uncertain state. Only asserted edges with resolved endpoints enter the asserted view. Ambiguous entities and missing units in flagged cells stay null. This routes declarations, not natural-language inference or the outgoing TSV lookup.

## Dated record lineage

Separate jurisdiction histories and set an as-of date. Preserve conflicting dates and locators for the same event; when discordance can change the as-of history, leave that jurisdiction unresolved. Future events and other jurisdictions do not supply missing state. Separately, keep original/amended filing IDs, revisions and amendment lineage. Compare entity, concept, unit, period and dimensions before comparing facts, and retain both source records even if contexts agree. This does not determine legal status.

## Publication history

For each notice revision retain the exact field locator: stated, explicitly absent by statement, or not reported in the checked section. Supersede only with an explicit same-field replacement and preserve both locators. A newer warning does not fill an older omission. For issue contents record snapshot, exact issue ID or online-first collection, item locator and stable article ID. Join sightings by exact ID or declared cross-reference, not title; retain both. Keep original language apart from translated notes. A missing or unusable abstract stays unavailable with its closest available locator.

## Release-qualified coverage

In a held release compare exact accessions, declared aliases and namespace qualifiers. Preserve separate IDs and candidate locators, including explicit redirects, deprecated IDs and declared successors. Keep collisions and splits ambiguous with all candidates; never redirect by text similarity.

For publication-to-entry routing, count distinct exact `entryId` matches to each `publicationId` in a valid pinned release. A verified zero sends that publication to manual extraction; invalid bytes or unavailable metadata are not zero. A nonzero count routes to the held entries but does not establish sufficiency. Neither case adjudicates actual domain identity or searches a live provider.

## Saved snapshot coverage

For like queries record snapshot and revision, expected pages and inspected/held page IDs. Missing pages are partial coverage; unknown inventory is not complete. Attach status changes by stable ID with both locators. Non-sighting in partial or complete retained pages does not imply withdrawal. Keep captured versions, draft and final separate; a held draft cannot fill an unavailable final. Group possible duplicates without merging IDs or counting confirmed cases.

For exports, keep labels, communications, recalls, spontaneous reports and classifications as distinct feed types. Record inclusive period, numbered held/missing/failed pages and dated row locators. Retain classification `supersedes` links. A complete empty result differs from a failed or partial export. Different literal values from distinct submitters flag review, not consensus. For annotation snapshots, reconcile only the same checked subject/context with linked release/build; retain each assertion, review level and locator. Keep discordance, missing assertion, low coverage and measured zero (including its unit) separate.

For a saved-page receipt, keep the dated snapshot pin and field locators. `observed-empty` is a captured empty string; `inaccessible` is blocked and `not-captured` is unrecorded and unblocked. Coverage counts observed fields, including empty ones, against the requested fields only. Export no field values. These records do not establish live access, registry status, association, or incidence.
