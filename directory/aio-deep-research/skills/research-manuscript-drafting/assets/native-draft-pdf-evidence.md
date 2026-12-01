# Native draft PDF checks

Run from the checkout root. The default run checks static venue preflight only; it does not inspect a PDF or invoke TeX:

```console
node --test test/research-manuscript-drafting/native-tail-draft-pdf.test.mjs
```

To opt into native inspection, set `AIO_TEST_PDFINFO` and `AIO_TEST_PDFTOTEXT` to trusted, already installed executables by absolute local path and `AIO_TEST_PDF_SCRATCH` to an existing absolute local disposable directory. Rerun the same command. Choose an offline environment. No input documents or tool arguments are accepted from the caller.

To authorize the synthetic venue build separately, also set `AIO_TEST_PDFLATEX` to a trusted, already installed MiKTeX or TeX Live `pdflatex` executable by absolute local path, and `AIO_NATIVE_TAIL_DRAFT_PDF_BUILD=1`. Rerun the same command. The pdfLaTeX format, `article`, `graphicx`, and fonts must already be available offline. The test disables shell escape and automatic installation or TeX resource generation. It does not fall back to a different compiler. Native calls have fixed arguments, time and output limits, and run in fresh subdirectories that the test removes.

## Expected assertions

| Frozen criterion | Original assertion | Consolidated assertion |
| --- | --- | --- |
| `6de3b8b1b8ad` — Methods evidence crosswalk | Native text from `results.pdf` page 1 binds the draft to the adjusted `0.28`, not the adjacent crude `0.62`. Page 2 has both values but no extractable estimate header, so its binding stays open. | The missing exclusion points to `protocol.txt:3` and `run.txt:2`. The required `run-v2` and executed `run-v1` point to `protocol.txt:2` and `run.txt:1`. The findings carry file digests and page 2 remains unresolved. |
| `9c48294b31b8` — Scholarly translation fidelity | Pair original pages 1 and 2 to translation pages 2 and 3 by native passage anchors. Leave the translated cover unmatched. Flag the change from “may decrease” to “baja con certeza” and point to original page 2 as authoritative. | Check both PDF digests against their selected input bytes and reject a swapped pin. The effect passage changes `-` to `+` and `SRC2` to `SRC3`; both source and translation have physical page and digest locators. Layout remains unverified. |
| `46cbb14b2808` — Venue template migration | Static preflight finds a stale class include and missing figure. Fixing only one leaves the other finding. The opt-in build uses the supplied class and reads the resulting PDF natively. | Neither a clean lint result nor the legacy PDF is build evidence. Compile in a fresh directory after both repairs. Use TeX's recorder to locate the staged inputs and emit the candidate source, class, raw log, and new PDF digests together with the linked preflight findings. |

These checks use only fixed synthetic inputs. A skipped, unavailable, or unsupported native observation stays open; nothing substitutes a static or synthetic receipt for a live compiler result. PDF text extraction does not establish visual column labels, glyph appearance, layout, figure legibility, or assistive-technology behavior. Actual sight and assistive-technology observations, broader bilingual editorial review, and real venue approval remain open.

## Static preflight only

Bind the exact candidate to a supplied venue profile and inventory. In the [migration replay](revision-bound-manuscript-preflight.md#preflight-a-venue-template-change), check literal standalone unadorned `\documentclass{...}` and `\includegraphics{...}` directives against the selected class and figure names. Stale class and missing figure are independent findings: attach file digest and line to each; fixing one does not clear the other. In the [fragment merge replay](draft-preflight-and-outreach.md#evidence-and-manuscript-preflight), use a separately supplied inventory of active literal labels across included fragments and report all collision locations. Keep wording or compression proposals outside the compile blockers.

This inventory method neither expands macros or dynamic includes nor resolves live dependencies, validates the live checklist, or builds a PDF. Even a clean replay plus an older PDF leaves compilation `not-run`. The opt-in route above is the separate observer: bind the actual staged inputs (including the exact class), raw log and new PDF to the same candidate and attempt. Do not move a build finding from an older revision to the corrected one.

## Held archive and diagnostics

- **Archive scope.** In the [held archive replay](manuscript-revision-evidence.md#separate-archive-closure-build-records-and-argument-review), walk from the supplied entry point using only in-memory members. The fixture recognizes one standalone literal `\input`, `\include` or `\includegraphics` with an explicit relative path and extension and optional comment. Resolve against the containing member in this fixture, not the live filesystem or a claim about TeX. Locate missing members, transitive root escapes and cycles. A `declared-references-resolved` record covers only those directives.
- **Normalized attempt.** Pin ordered `[file, sha256]` pairs, the normalized log snapshot, and output bytes if the attempt claims a successful output. Keep the fixture's unresolved-label warning and malformed-math error at the source-member digest and line; a stale log, wrong output or unresolved diagnostic blocks readiness. `held-records-current` does not mean a build was observed. The separate failed-attempt/stale-PDF control (`node --test test/research-submission-packaging/scripts/check-manuscript-build.test.mjs` from the checkout) distinguishes the old PDF's observed digest from the failed attempt's absent output digest.

## Exact candidate warning and page cap replay

In the [warning and cap replay](abstract-coaching-and-build-diagnostics.md#keep-build-diagnostics-separate-from-rendered-review), the raw warning line (overfull table or font substitution) stays bound to its log, candidate PDF and exact inputs even after a zero exit. Keep the paper, figure and review revisions separately bound. The page counter reads the candidate itself; bind count and cap to its digest. Changing only the figure invalidates the old receipt before rebuild. The new count can block on the same cap. This is a separate opt-in observer, not proof from static preflight. Keep rendered visual review `not-performed` unless actual pages of that candidate were reviewed; logs and counts do not establish clipping, legibility or approval.
