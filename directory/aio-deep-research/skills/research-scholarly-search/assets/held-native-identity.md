# Reconcile held native identities

These fictional records are not authority authentication or real entity resolution.

## Work, person and venue IDs

The saved terminal CS page groups repeated DOI sightings as one work. It keys people by scoped ID and venues by authority URL, never by their display labels or the work DOI. The third sighting has no venue identifier and stays unresolved. A terminal page marker is not a coverage claim for the entire index.

In `reconcileCsPage`, `cs:north` and `cs:south` share the DOI `10.0000/kite` (the second sighting uses uppercase `KITE`) but have distinct person IDs `fictional-cs/rq-1` and `fictional-cs/rq-2`. Their venue authority URLs are `https://kite-index.invalid/venue/ks` and `https://kite-index.invalid/venue/kss`. The `cs:unresolved` row repeats `rq-1` but has no DOI or venue authority URL. Do not resolve these fictional identifiers.

## Institute redirects and name candidates

`crosswalkHeldInstitutes(held, lookup)` uses a named `authority`, an `institutes` list of `{ id, label, aliases }`, and `redirects` with `{ obsoleteId, currentId, originalAlias, locator }`. An `{ kind: "obsolete-id", value }` lookup resolves only to a single current ID named by a held redirect. Keep the original alias, current aliases, locator, and SHA-256. Conflicting redirects remain ambiguous. A `{ kind: "name", value }` lookup can suggest candidates using held labels and aliases; similarity or even one name candidate does not establish identity.

Use the [held byte and capture-pin contract](held-harvest-tombstone-replay.md#windowed-harvest) for these inputs.
