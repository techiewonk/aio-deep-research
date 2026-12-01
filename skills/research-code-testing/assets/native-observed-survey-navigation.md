# Native survey and archive navigation

Run the checker from a source checkout with Node and a trusted, preinstalled Chromium executable. Set both variables explicitly. Use a disposable local scratch directory that already exists, not a browser profile. For example, in PowerShell (replace the sample paths with your local paths):

```powershell
$env:AIO_TRUSTED_CHROMIUM = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\path\to\disposable-scratch'
node skills/research-code-testing/scripts/check-native-observed-survey-navigation.mjs
```

The source checkout also supports the same grouped check with `node --test test/research-code-testing/scripts/check-native-observed-survey-navigation.test.mjs`. The test skips when both variables are unset; a partial or invalid selection fails. The checker itself requires both variables. Use an offline environment. The checker opens two fresh, separate headless Chromium profiles, blocks HTTP(S) and WebSocket requests in the fixture targets, and drives keyboard input over a private pipe. It generates only fixed synthetic files and removes only the scratch subtree it created. The receipt includes Chromium versions, viewport and theme settings, and SHA-256 hashes checked against the pinned fixture bytes.

## Expected evidence

| Criterion key | What the checker requires |
| --- | --- |
| `40fb3ace6314` | Locate the filter by Chromium accessibility role and name. A keyboard change persists when the first profile revisits the page; the second profile still shows the unfiltered items with no stored filter. |
| `6f7456c19bf1` | The Methods page renders and the local specimen image loads. Tab reaches the Results link and Enter opens Results. A missing anchor fails navigation even when the page and image render. The intact link reaches the intended anchor. |
| `548cb028b79b` | The image loads at 120 × 60 CSS pixels and fits without horizontal overflow at 390 × 800 and 1024 × 800. At both widths the wrong fragment fails and the correct one passes. Screen-reader review is recorded separately as not run. |
| `208a103f5655` | With Skip keyboard-focused, the outline remains 3 CSS pixels in the light control and healthy dark control; the dark fault removes it. The French control shows and exposes `Passer`; the fault still shows `Passer` but exposes `Skip`. The receipt routes the findings to the questionnaire UI/theme and localization owners, respectively. |
| `3cb890dac275` | The page-load-only smoke check passes both archive variants, so replace it. Keep the navigation check and remove its duplicate only when both independently catch the missing target. Keep the sole calculation-and-lineage guard: it expects mean `5` with input IDs `pilot-a,pilot-b`, rejects mean `2`, and rejects the wrong lineage even when the mean stays `5`. |

The grouped Skip check separately expects a trusted keyboard activation to reach Question 2. It must reject the seeded route to Question 3, and in both branches the response field must remain absent immediately and on revisit. A separate Answer activation writes one response and confirms the storage check can see it on revisit.

These are expected assertions, not run results. The check does not establish behavior for other browsers, a manual keyboard pass, a screen reader or other assistive technology, real participants, or rights. A launch, timeout, or fixture error is a failed run, not evidence that a seeded defect was detected.
