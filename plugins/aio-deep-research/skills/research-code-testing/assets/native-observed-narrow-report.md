# Narrow report browser journey

Use this checkout-only acceptance test to detect seeded report defects that a figure or source audit alone cannot see. The test has one fixed, synthetic HTML build and uses a real local headless Chromium process; it does not test a deployed report.

## Run from the repository root

Set `AIO_TRUSTED_CHROMIUM` to the fully qualified local path of a trusted, preinstalled Chromium executable. Set `AIO_CHROMIUM_SCRATCH` to an existing fully qualified local directory reserved for disposable output. Then run:

```sh
node --test test/research-code-testing/native-observed-narrow-report.test.mjs
```

Without both settings the test is skipped, not passed. The runner uses a fresh profile, a private DevTools pipe (no listening port), a pinned local page and offline browser targets. There is no personal profile or live data fetch. The load failure is seeded with a pre-aborted request to a fixed local `data:` URL. The runner removes only the temporary directory it creates.

## Expected receipt

The test prints a JSON diagnostic with the HTML SHA-256 (`26fe2cdb1bc1357827cd903fdebce64b62272e5635e2be26cf277c9d73b3f05b`), Chromium product and revision, viewport, actual focus sequence and results. It compares 390 × 850 CSS pixels with a fresh 1,000 × 850 CSS-pixel view of the same build. `Tab` and `Shift+Tab` traverse in both directions; `Enter` activates the focused control. The test checks browser-reported trusted key and click events, not scripted focus changes.

| Criterion key | Expected at 390 px |
| --- | --- |
| `9856f745cb5f` | From a fresh load, press `Tab` then `Enter` on **Load details** (`#fetch`). The panel is present but blank, without a label or status message, after `AbortError`. The next `Tab` lands on `#chart-summary`, not **Restore cached result** (`#retry`); the reverse path also skips recovery. A separate pointer activation restores the local cached value. |
| `17c7a26a686c` | After inspecting and collapsing the chart, tab to `#row-a`, then `#row-b`. A remains selected; B is focused but not selected. Their computed indicators match, while idle C differs. Pressing `Enter` does select B: the blocked task is identifying focus independently of selection, not changing selection. |
| `a38749352c39` | The figure retains its labelled 3-of-8 value and its summary opens and closes with `Enter`. In the same view `#uncertainty` has no visible box, and B has no distinct focus indicator versus selected A. At 1,000 px the note is visible and the indicators differ. |
| `46923fcfda82` | With `#chart-summary` focused, press `Enter` twice to open and close the chart reading. The next `Tab` goes directly to `#row-a`; `Shift+Tab` from A returns to the summary. Neither **Open chart source table** (`#source`) nor **Reopen caveat** (`#reopen`) is reached. Both work via separate pointer activations; at 1,000 px they open from the keyboard. |

The wide control should produce none of the listed blockers. A passing test means the narrow defects were observed as expected; it does **not** clear release readiness. Focus appearance here is a computed-style comparison, not a visual or contrast audit. Manual retesting, assistive technology, real users or rights observations, other browsers and physical mobile devices remain not run.
