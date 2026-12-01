# Pinned vocabulary candidates

Use this offline example to separate **registration eligibility** from **candidate lookup**. It uses an invented lamp inventory: two vocabulary versions and two teaching tables stored as fixed UTF-8 inputs in the bundled checker. It reads no external vocabulary or user data.

From this skill directory, run:

```sh
node scripts/check-pinned-vocabulary-candidates.mjs
```

The checker prints JSON and takes no arguments. `pins` lists each held revision and the SHA-256 digest of its exact fixture bytes. A revision alone is not a pin; a missing or mismatched digest is rejected rather than falling back to another version.

## Registration and reload

Registration produces a demo record only for an exact active ID under the requested pin. The record keeps the original ID and label as entered, even if the vocabulary label differs. Aliases and replacement candidates are not valid registration IDs.

| Input ID | `workshop-v1` | `workshop-v2` |
| --- | --- | --- |
| `ITEM:OLD` | Eligible | Blocked as obsolete; two possible replacements |
| `ITEM:STRIP` | Blocked as unknown | Eligible |
| `ITEM:MISSING` | Blocked as unknown | Blocked as unknown |

`reloaded` rechecks the serialized `ITEM:OLD` record against its stored `workshop-v1` pin after the example registers `ITEM:STRIP` under `workshop-v2`. Rechecking `ITEM:OLD` under `workshop-v2` returns the obsolete term and both replacement candidates, but no record and no selected replacement. Reload checks eligibility, not record authenticity; it does not query a persistent registry.

## Read the candidate lists

`candidateState` is `zero`, `one`, or `multiple`. The output keeps the literal input even when there are no matches. For vocabulary lookups, `matchedTerms` keeps the matched label and status, including the obsolete entry, while `candidates` records each target and how it was found under the pin. For example, `desk arc` has one candidate under `workshop-v1`, `reading light` has two, and `unlisted` has none. Under `workshop-v2`, `reading light` has one. A single candidate is still a lookup result, not a rewrite of the source row.

The fictional stock-to-item crosswalk retains `STOCK:00` with no match, `STOCK:01` with one match, and `STOCK:02` with two. For the teaching synonym `study glow`, `teaching-east-r3` supplies `ITEM:ARC` and `teaching-west-r8` supplies `ITEM:CUBE`; `unlisted` matches neither table. Each teaching result records both examined revisions and their digests, including empty matches. Each candidate names the table that supplied it. A missing or mismatched teaching pin blocks the lookup rather than reporting a partial result.

This example does not establish real-world equivalence, approve replacements, or update any source data.

## Scoped placements and locators

For scoped placement, keep the catalog, layout, position and revision together even when the stable ID is shared. `reading nook` returns two distinct IDs and three placements; one placement has no position. Do not fill that position from a different layout or silently select a candidate. A disposition note cites a literal substring using zero-based, half-open offsets into the held excerpt. With no note, the lookup is unreviewed. Reviewed and provisional labels, historical merges and an unresolved obsolete label stay visible; a recorded label or note does not authenticate a review or establish equivalence. The fixture records the digest of each supplied snapshot serialization; the existing pinned checker separately enforces expected pins on lookup.

This placement replay is separate from registration eligibility; exact bytes and review notes are not authority.

## Evidence codes and registration

The separate fictional evidence ledger retains both codes for the same workshop term with branch and release. Apply the [obsolete-ID registration rule](pinned-vocabulary-candidates.md#registration-and-reload) without dropping the ledger entry or choosing a replacement. The original external authority condition is held: a separate approval record for the exact annotation source is required. Local behavior tests cannot supply it.
