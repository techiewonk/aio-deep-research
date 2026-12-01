# Amended application preflight

This fictional exercise starts with a seven-page unsent draft and a preflight that passed under call v1. Call v2 reduces clause 4.1 from **8 pages to 6 pages** and adds clause 4.2: **“Declare any donated materials, or state that none were received.”** The retained draft is one page over the new cap and has no declaration.

From the `research-proposal-and-funding` skill directory, run with Node.js 22+:

```sh
node scripts/check-amended-application-preflight.mjs
```

The checker reports both clause-level differences and exits `1` (`blocked`). It preserves the historical result as `passed` but marks that check `stale`: its call pin is for v1, not v2. The output identifies the same unsent draft by revision and digest. Neither file nor draft is rewritten. Shorten the narrative and obtain a truthful declaration from the applicant before checking a new draft against v2. Preflight is not submission approval; the checker cannot send or submit anything.

## Pinned packet

The local checker verifies SHA-256 of each exact UTF-8 record before interpreting it. LF and CRLF delimit records and are not part of the pins; spaces inside or after a record are. The packet is ordered: original call, amended call, draft, historical check. The pins identify these fictional bytes, not the authenticity of any real funding call. Altered or malformed input exits `2` without a preflight report.

```jsonl amended-application-preflight
{"id":"tile-garden-call","revision":"v1","pageCap":{"clause":"4.1","pages":8,"text":"The narrative must not exceed 8 pages."},"declaration":null}
{"id":"tile-garden-call","revision":"v2","amendsSha256":"fcc4d7b7877a79065a7e4861bbddcc56cab936571b0891f097575e511e2ac1d9","pageCap":{"clause":"4.1","pages":6,"text":"The narrative must not exceed 6 pages."},"declaration":{"clause":"4.2","text":"Declare any donated materials, or state that none were received."}}
{"id":"tile-garden-application","revision":"v1","status":"unsent","narrativePages":7,"declaration":null,"title":"A garden of paper tiles"}
{"id":"tile-garden-preflight","revision":"v1","callSha256":"fcc4d7b7877a79065a7e4861bbddcc56cab936571b0891f097575e511e2ac1d9","draftSha256":"5bff417b3ca56a861376d1411990b3a805138aab83acc1b011b783a5c8d8341f","result":"passed"}
```
