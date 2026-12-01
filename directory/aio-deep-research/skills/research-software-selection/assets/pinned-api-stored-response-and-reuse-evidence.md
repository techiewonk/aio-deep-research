# Software selection evidence replay

From the repository checkout root, run:

```sh
node --test test/research-software-selection/scripts/check-pinned-api-stored-response-and-reuse-evidence.test.mjs
```

The replay uses fictional in-memory records only. A fixture match does not verify an installed package, model runtime, vendor claim, license or permission, deployed library, or recovery action. The checker performs no candidate imports, serving, candidate acquisition, or native execution. Each requirement has separate original and consolidated tests.

## Pinned API and stored response

| Check | Fixture outcome |
| --- | --- |
| Import and call | `paper-desk` at `desk-r1` lists `tidy`. `stamp` has evidence only at `desk-r2`; it is blocked at `desk-r1`. |
| Signature | `tidy(text): text` matches at `desk-r1`. `fold` is absent from the extract, and the extract does not substantiate `tidy(number): text`. Neither is allowed by the fixture. |
| Stored preflight | Hash the inert UTF-8 payload and compare it with the expected SHA-256. Check the quantization label and structured reply separately. A digest mismatch blocks fixture readiness even when the stored reply and label pass. The label is metadata, not an inspection of a model format. |
| Projected memory | Toy total = 10 MiB weights + 2 MiB per token for cache + 4 MiB headroom. Against a 20 MiB budget, 2 tokens fit at 18 MiB and 4 tokens exceed at 22 MiB. The supplied 17 MiB peak stays separate; no measurement is performed. |

Missing memory evidence remains unknown; an invalid supplied peak fails validation. A supplied zero that passes validation is reported as zero, not as an unknown peak. An absent symbol means absent from the frozen extract, not proven absent from a real package.

## Compatibility, decision, and reuse

| Check | Fixture outcome |
| --- | --- |
| Library compatibility | Losing support for `toy-lib-1` holds rollout even when rows still match. Changing key `desk-2` to `desk-3` also holds rollout. The held rollback export must match the baseline rows by key and content, and the add-on must match `toy-addon-1`; no restore is attempted. |
| Decision note | `Desk policy` (`policy-r4` §2.1) specifies 7 days; `Tray contract` (`tray-r2` §4(b)) specifies 30 days for the same toy index. The note quotes both and labels the consequence as inferred. Which clause governs is an unresolved question for the fixture owner, not an automatic choice. |
| Paper-to-code reuse | An exact frozen match on paper revision, technique, repository, revision, file, and a recorded locator ranks before unverified leads. The example pins `desk-sort` at `sort-r1`, `src/sort.txt`, Example 2. A paper-only lead is unverified; the replay does not fetch or inspect candidate files. |
