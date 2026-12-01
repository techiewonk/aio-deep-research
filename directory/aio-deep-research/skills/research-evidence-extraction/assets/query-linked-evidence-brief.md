# Query-linked evidence brief

Use `check-query-linked-evidence-brief.mjs` to hand off two attributed candidates from a frozen search record. The first candidate is attributed to a pinned snippet and has one citation to a separately pinned, checked guide selection. The second is attributed to undated metadata, has a separate failed fetch, and has no citation. A checked selection confirms which text was captured and selected, not whether the text entails the candidate assertion. This checker does not search, retry retrieval, or assess scientific support.

## Prepare the held input

Build a version 1 packet with [the packet script](../scripts/mixed-source-evidence-packet.mjs). Use exactly four records:

| Record | Required state | Role in the brief |
| --- | --- | --- |
| Guide | `checked`, `official-documentation`, real `publishedOn` date, pinned text span | Only citation; includes literal selected text and its locator |
| First hit | `snippet-only`, pinned text span | Attribution only, never a citation |
| Second hit | `metadata-only`, `publishedOn: null`, `held: null` | Attribution only; fact and date remain unverified |
| Second fetch | `failed`, `publishedOn: null`, `held: null` | Separate failed attempt; provides no evidence |

For each record include `metadata` with `title`, `sourceRef`, `queryId`, `capturedOn`, and `publishedOn`, with dates written as `YYYY-MM-DD` and unknown publication dates kept as `null`. Assign a distinct `decisionKey` to every record. Within each pair use the same `sourceId`, `sourceRef`, and exact `queryId`; across the two pairs use different query IDs. Give the guide and snippet different snapshot paths and independent SHA-256 pins. Text spans use zero-based Unicode code-point offsets with an exclusive end; pins cover the entire original file bytes, not the selected text.

Provide version 1 declarations as one compact `JSON.stringify` line, with no BOM or trailing newline. `assertion` is declared attribution text, not a new extraction or a claim that the checker verified. Example with synthetic IDs:

```json
{"schemaVersion":1,"snippetFact":{"factId":"desk","queryId":"q-Desk","assertion":"The snippet records a 09:00 opening.","hitKey":"desk-hit","guideKey":"desk-guide"},"metadataFact":{"factId":"annex","queryId":"q-Annex","assertion":"The listing suggests a 10:00 opening.","hitKey":"annex-hit","failedFetchKey":"annex-fetch"}}
```

## Replay the handoff

From a checkout, with a POSIX shell and Node.js:

```sh
scripts=skills/research-evidence-extraction/scripts
node "$scripts/mixed-source-evidence-packet.mjs" manifest.json > packet.json &&
  node -e 'const fs = require("node:fs"); process.stdout.write(Buffer.concat([fs.readFileSync("declarations.json"), Buffer.from("\n"), fs.readFileSync("packet.json")]))' > brief-input.bin &&
  node "$scripts/check-query-linked-evidence-brief.mjs" "$PACKET_SHA256" "$DECLARATIONS_SHA256" < brief-input.bin
```

Set the two variables from separately recorded trusted pins: the packet hash covers verbatim packet stdout including its final LF, and the declaration hash covers only the compact JSON bytes. The LF separator is not part of either pin. The checker trusts that the packet came from a reviewed local replay; it checks the pinned receipt, not the underlying files. To check current held files, regenerate the packet and compare it with the original pin. The digest does not authenticate a new packet or make a self-pinned assertion trustworthy.

A successful run writes JSON with two attributed facts and exactly one citation. Missing dates remain `null`; a recorded capture date is not a publication date. Wrong pins, malformed framing or JSON, extra fields, wrong query joins, and a missing or stale required snapshot exit nonzero without a partial brief. Input is capped at 64 KiB total and 8 KiB for declarations. This is a two-candidate handoff, not a general evidence or claim audit.
