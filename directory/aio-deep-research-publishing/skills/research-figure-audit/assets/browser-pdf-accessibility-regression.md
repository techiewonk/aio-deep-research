# Figure accessibility regression review

Review the delivered HTML and PDF separately. Keep one row per artifact revision, task and locator. Record the criterion, method, observed status (`pass`, `fail`, or `not-tested`), evidence, severity for failures, and a repair and retest. An absent tool or unsupported observation is not a pass. This exercise is not a compliance review.

## Worked findings

The browser test uses Chromium keyboard input and computed styles on three pinned, light-theme synthetic builds. The PDF finding comes from a separate pinned, one-page synthetic companion; `pdfinfo -struct-text` checks the structure, not the visual layout or screen-reader output. Severity describes impact on these tasks, not conformance.

| Criterion and locator | Observed status and evidence | Severity | Repair and retest |
| --- | --- | --- | --- |
| WCAG 2.2 2.1.2, HTML `figure #inspect` → `#next` | **Fail**, A and C. From the focused Inspect control, Escape, Tab and Shift+Tab each left focus on `#inspect`. B allowed Tab to `#next` and Shift+Tab back. | High: blocks keyboard traversal | Remove the cancellation of native traversal. In a freshly pinned build, Tab onto the control, then verify forward and reverse traversal without a pointer. Repeat the full task: C shows why B's pass cannot be carried forward. |
| WCAG 2.2 4.1.2, HTML `figure #inspect` | **Fixed** in C. The keyboard-focusable button's computed accessibility name was empty in A and B; it was `Inspect totals` in C. | Medium in A/B: unnamed control | Keep a visible text label. Tab onto the control and verify the browser exposes the expected name on the new build. This is not a screen-reader test. |
| Screen-reader task, HTML `figure #inspect` | **Not tested**. Did not verify that a screen reader announces the control while the reader moves through the figure. A browser accessibility-tree name is not equivalent. | — | Record the screen reader, version and browser; navigate the figure and record the actual announcement. |
| WCAG 2.2 1.3.1, PDF page 1, Table 1, row 1 column 1 (`Day`) | **Fail**. Poppler 24.04.0 found `Document → Table → TR → TD` and no `TH`; the intended header was tagged as data. PDF SHA-256 `6ff6a19017bfd636f15a194d9e349ca24658e9a290bbaab0a4197c7f4a991830`. | Medium: the header role is missing | Correct the source table header and re-export. Pin the revised PDF, inspect the same cell for a `TH` and verify its column association. No repaired table was tested. |
| WCAG 2.2 1.4.3, HTML `#axis` and `#badge` (separate checks) | **Fail**, C. Each normal-size label resolved to opaque `#aaa` on `#fff`, **2.323:1** vs. **4.5:1**. Both were **15.910:1** on A and B. | Medium: axis text and badge are hard to read | Darken each treatment and recompute its ratio independently on the new pinned build. Use the displayed foreground and backing, not a palette token from an earlier revision. |
| WCAG 2.2 1.4.3, HTML `#pattern` | **Not tested**. The translucent repeating gradient over the light surface has no single supported backing value; no ratio was issued. | — | Evaluate the actual composited backgrounds behind the label, including the lowest contrast, or provide an opaque text backing and remeasure. |
| WCAG 2.2 1.4.1, HTML `#a`/`#b` lines and `#ka`/`#kb` legend keys | **Fail**, C, independently of text contrast. Browser geometry and presentation showed matched line shapes and matching solid styles with no distinguishing markers or line patterns. The separate legend maps the traces by color alone. | Medium: reader cannot identify the traces by their keys without color | Add dashes, markers or direct labels. With color removed, check that each trace still maps uniquely to its key. |

For the B→C comparison, use A only as relevant history: the button name failed in A and B and passed in C (**fixed**), the axis contrast passed in A and B and failed in C (**new**), and keyboard exit failed in A, passed in B, and failed again in C (**recurrent**). Do not classify a missing observation as a pass or a repair. The browser diagnostics bind each of these observations to the SHA-256 of the HTML build actually supplied to the browser.

## Replay in the source checkout

Opt in with absolute paths to a trusted preinstalled Chromium (`AIO_TRUSTED_CHROMIUM`) and an existing disposable local scratch directory (`AIO_CHROMIUM_SCRATCH`); the harness creates and removes its own profile. For the tagged PDF, select a trusted installed Poppler `pdfinfo` (`A11Y_PDFINFO`) and set `A11Y_TEST_TMPDIR` to disposable local scratch. From the repository root:

```text
node --test --test-name-pattern "observed figure accessibility|observed PDF tags" test/research-figure-audit/browser-figure-accessibility-regression.test.mjs test/research-submission-packaging/scripts/check-accessibility-provenance-and-remediation.test.mjs
```

A skipped run is not observation evidence. The contrast calculation uses browser-resolved opaque sRGB pairs, not anti-aliased pixel samples; the series check examines only the fixed specimen's trace and key styles and geometry. None of the steps establishes accessibility compliance.
