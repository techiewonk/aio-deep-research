# Held priority families and claim locators

Use this offline exercise to check that fictitious publication records stay grouped by their exact priority identifiers and that declared feature links point to a specific publication and claim number. It does not look up patents, infer claim coverage, resolve real priority, or give a legal conclusion.

## Inputs

- Use a local mixed-source evidence manifest with `other`/`checked` items. Each `sourceId` must match the publication’s `toy-` identifier. Point each `held` entry at the whole UTF-8 text record using a zero-based `text-span` and its exact SHA-256. The packet helper verifies and selects these held records.
- A publication record contains `publicationId`, `title`, `priorities` (1–8 distinct `toy-` identifiers), and `claims` (1–32 `{number,text}` entries with unique positive numbers up to 999). Write compact `JSON.stringify` output with no BOM or trailing newline.
- A comparison is another compact UTF-8 JSON record, with `schemaVersion: 1`, `focusPublicationId`, and 1–16 `{feature,locator}` entries. A feature is a distinct lowercase phrase. A locator is `{publicationId,claimNumber}` or `null` when no link is declared. Hold the expected packet stdout SHA-256 and comparison SHA-256 independently of the replay.

```text
node scripts/check-held-priority-family-and-claim-locators.mjs MANIFEST PACKET_SHA256 COMPARISON_SHA256 < comparison.json
```

Run from the skill directory in a shell that supports stdin redirection. The checker rejects nonmatching pins, malformed records, partial held selections, and locators that do not point to the exact phrase in the indicated claim in the focus family.

## Example result

All three invented publications are titled **Desk tray**. `toy-a` and `toy-b` share the exact set `toy-p1`, `toy-p2`, even if listed in different orders. Keep `toy-c` separate: it shares `toy-p1` but not the entire set. Report three publications across two families, with two distinct members in the focus family.

| Feature | Locator | Result |
| --- | --- | --- |
| raised rim | `toy-a`, claim 1 | Located in the held claim text |
| sliding divider | `toy-b`, claim 7 | Located in the held claim text |
| rubber foot | None in the focus family | Unresolved; the outsider’s claim does not supply a match |

A located feature confirms a literal phrase at the declared locator, not a finding about technical equivalence or legal scope. An unresolved feature is not evidence of absence beyond the held comparison. Both search and legal assessment are reported as not performed.

## Scoped claim and reference trace

Select toy claim records in the declared jurisdiction and date scope. The trace format has one numbered claim per line, `; ` between element labels, and optional `depends on N; ` before a dependent claim's own elements. Keep dangling dependency edges without adding inherited elements. Match elements only to exact standalone reference lines and compare `FIG. N: M = label` lines for conflicting numeral uses. Missing elements, disputed numerals, and uncertain supplied candidates remain open in the selected scope. This is neither the literal chart parser below nor a determination of disclosure, clearance, infringement, or freedom to operate.

## Literal claim chart

Use a pinned revision of held text with exact one-based lines such as `Claim 1: …`, `Claim 2 from 1: … [Fig A]`, and `Fig A: …`. For a named dependent claim, look for one occurrence of each supplied phrase in each claim line. Keep the exact line and its zero-based, end-exclusive **line-relative UTF-16** span. Preserve ambiguity, missing phrases, and absent exhibit locators without guessing. The exhibits are held text diagrams, not inspected figures; a match is not legal scope or validity.
