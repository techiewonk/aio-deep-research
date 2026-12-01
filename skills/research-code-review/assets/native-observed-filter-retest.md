# Study results: label and keyboard filter retest

Run this opt-in acceptance test from the source checkout. Select a trusted, preinstalled headless Chromium executable and an existing local directory reserved for disposable scratch. Use neither a personal profile nor the path to a personal browser session.

```powershell
$env:AIO_TRUSTED_CHROMIUM = 'C:\absolute\path\to\chrome-headless-shell.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\absolute\path\to\disposable-scratch'
node --test test/research-code-review/native-observed-filter-retest.test.mjs
```

If either opt-in is unset, the test skips and there is no browser evidence. The test uses a fresh profile, a private DevTools pipe, and offline navigation to two fixed script-free data pages. Chromium and the checkout's `check-review-receipt.mjs` run with bounded waits and output. The profile and generated receipts are confined to the new scratch directory.

| Frozen criterion | Expected evidence |
| --- | --- |
| `711143dd9f9e` | The baseline checkbox has no visible label or Chromium accessibility name. The revised checkbox has the rendered label and name “Complete visits only.” The receipt accepts only the label correction. Modal entry, exit and focus return are not run; the modal finding remains open, and a receipt that attempts to close it with a `not-run` check is rejected. |
| `b6d9fe92dc6f` | A keyboard trace reaches the plot and ArrowRight changes the plotted count from 1 of 4 to 3 of 4. Both Tab and Shift+Tab bypass the two rendered, enabled filter checkboxes. The receipt keeps filter reachability open. The bundle budget is **unknown**: no application bundle or budget measurement is in scope. |

The expected overall receipt status is `not-ready`. The two fixture SHA-256 digests below bind any browser observations to those specific generated pages:

- Missing label: `f27c999311ce3542fa7335e30e4d3f721675a25b023e7b99f08bc6e638dc4051`
- Restored label: `12151e4ee838ab3486596f89f18c90850be930129dc2883775b248b6cc69fee7`

These are expected assertions, not run results. The accessibility name comes from Chromium's tree, not from an assistive technology session. Manual keyboard, assistive technology, users, other browsers and real application paths are not tested. The receipt checker checks scope and recorded status; it does not itself observe browser behavior or approve a release.
