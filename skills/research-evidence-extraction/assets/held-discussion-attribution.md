# Held discussion attribution

Use this offline check to associate declared posting assertions with held discovery and capture records. It replays the local mixed-source evidence packet; it does not retrieve pages, infer what a post said from metadata, adjudicate entailment, or verify either assertion.

## Replay contract

1. Keep a local version 1 mixed-source manifest and its held captures. Retain the SHA-256 of the packet's exact stdout bytes from an independently reviewed replay. Retain a second pin for the exact UTF-8 declaration bytes. Do not generate new pins from the inputs under check or reserialize the packet when computing its pin. A pin proves byte identity with the retained record, not source authenticity.
2. On stdin pass a declaration object encoded as compact `JSON.stringify` output, without a BOM or final newline (maximum 16 KiB). The version 1 object has `schemaVersion: 1`, `platformWindow: "unobserved"`, `similarityLinks`, and `postings`. Each list contains 1–16 records. Unknown fields and repeated JSON members are rejected.
3. Run from the checkout (this argument redirection uses a POSIX shell):

   ```sh
   node skills/research-evidence-extraction/scripts/check-held-discussion-attribution.mjs MANIFEST PACKET_SHA256 DECLARATIONS_SHA256 < declarations.json
   ```

A similarity link has `seedKey`, `hitKey`, and `queryId`. The keys refer to distinct packet items. The hit must have a pinned `similarity-only` capture and no available selection, match the declared query, and carry a `seedRef` equal to the seed item's `sourceRef`. The hit's own `sourceRef` identifies the target. This checks a recorded discovery edge, not whether the target is substantively similar or verified.

A posting record has `postKey`, `queryId`, `assertion`, `unseenReplies: "unknown"`, and `primaryGuideKey` (a packet key or `null`). `postKey` identifies a practitioner report and `queryId` must match its packet metadata. A held truncated report retains its snapshot pin but contributes no available selection. A metadata-only record contributes no held bytes; its declared assertion is an attribution from metadata, not an inspected quotation. `publishedOn` is carried from the packet and must be an ISO calendar date or explicit `null` for unknown. `platformWindow: "unobserved"` does not imply silence, zero results, or known coverage. A failed retrieval stays distinct from either a zero result or an unavailable source.

A guide key can link a truncated posting to an independently checked, pinned official text selection. The exact excerpt remains in the packet, separate from the declared assertion. A metadata-only posting cannot cite a guide in this contract. Even if a posting claims that a guide requires amber labels and the guide excerpt calls them optional, the check reports declared attribution and does not return a support or contradiction verdict.

## Offline checkout tests

```sh
node --test test/research-evidence-extraction/held-discussion-attribution.test.mjs test/research-evidence-extraction/scripts/mixed-source-evidence-packet.test.mjs
```

The first-party fixture exercises a scholarly seed and a dedicated similarity-only hit, an official guide, two synthetic posting assertions tied to separate queries, and snippet-only, unavailable, and failed captures. It also checks exact replay, changed bytes, malformed declarations, wrong associations, and missing or invalid publication metadata. It makes no claim about real posts, providers, or platform coverage.
