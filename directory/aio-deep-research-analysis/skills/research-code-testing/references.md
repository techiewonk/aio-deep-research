# research-code-testing references

Worked examples and method guides for the research-code-testing skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="anomaly-replay-and-browser-handoff"></a>

## Local anomaly replays and browser handoff

From the checkout root, run the shared synthetic fixture with `node --test test/research-code-testing/scripts/check-anomaly-replay-and-browser-handoff.test.mjs`. It uses fixed fictional records and built-in Node modules. Neither test starts a browser, server, or background job. A passing test means the fixture distinguished its seeded outcomes; it does not attest to a delivered application.

### Localize an anomaly before interpreting it

1. Preserve the first input bytes and digest, candidate revision, and output before any intervention. Choose an oracle independent of the suspect transformation, including expected row IDs as well as totals.
2. Change only one thing per replay. Hold revision and transformation fixed to test changed input; hold input and revision fixed to substitute a formatter or a transformation. Keep the old and new records, not just the new result.
3. Resolve stack locators against the pinned candidate. An old locator can be a lead but is not evidence of cause. Reduce the failing input while preserving the mismatch, then substitute the suspected transform and compare both outputs with the oracle. Leave other transformations unconfirmed unless separately tested.
4. Replay an unusual value on the unchanged input. If it recurs and matches the oracle, distinguish it from a calculation failure. This says nothing about external validity or scientific interpretation.

| Synthetic case | Expected witness and interpretation |
|---|---|
| Changed input | `a=3, b=0` produces `3`; replaying `a=2, b=0` with the same calculation produces the expected `2`. The original is still in the receipt. |
| Dropped row | The result keeps total `2` but loses row `b`. Substituting the formatter changes the displayed bytes, not the missing row. Import selection and aggregation join remain untested. The old `sum` locator has no candidate match; a one-row `b=0` witness isolates the candidate's zero-dropping transform, not the stale locator. |
| Unusual total | `c=101` exceeds a toy watch threshold of `100`, repeats, and agrees with the hand-checkable oracle. The watch threshold flags review, not failure. |

### Keep browser observations separate from component checks

The Skip fixture tests the question projected for display and the in-memory response records separately. Starting on question 1, **Skip** should show question 2 without writing a response. The seeded transition projects question 3 and leaves existing responses unchanged. **Next** projects question 2 and adds a record, providing a control for the write assertion. This is not a DOM or persistent-store observation.

For a delivered first-party synthetic build, keep a receipt with the exact build digest, entry file and page labels (no service URLs), browser and viewport, initial state, ordered actions, expected and observed output, and any independently inspected state. Record `failed`, `passed`, or `unperformed` per assertion. An unperformed check needs an owner and a next action; a neighboring pass is not a substitute. Reuse the scoped narrow-width uncertainty and recovery evidence in `mobile-keyboard-observed-proof.md` only for its pinned fixture. The component replay `node --test test/research-code-testing/scripts/check-mobile-empty-state-and-caution.test.mjs` checks the corresponding modeled visibility and keyboard path, not a new renderer observation.

| Open browser surface | What the next local run needs to observe |
|---|---|
| Supplement, viewer, or archive | At narrow and wide widths, check whether the methods link and table are fully visible. Tab to the methods/results navigation and activate it; record the destination separately from first-page render, process health, figure identity, control behavior, or data checks. |
| Explorer filter | Select one filter value; separately inspect the selected data and the visible row IDs after the action. A correct request does not prove the table repainted. |
| Help and accessibility | Compare each documented control with the delivered controls. A missing control fails that check. Leave assistive-tech checks unperformed until the accessibility test owner runs the keyboard and screen-reader sequence on the pinned build and records what was reachable and announced. |
| Fetch-error recovery | Trigger the seeded fetch failure at the pinned narrow width, inspect the error label and uncertainty note, then Tab from the chart control to the recovery action. Check visible focus feedback separately from reachability; if reached, press Enter and inspect recovery. Existing filtered-empty evidence does not establish behavior on a fetch error. |
| Survey state | From question 1, activate Skip and inspect the rendered question and stored records. Submit a known answer and reload, then read the stored answer; reload alone leaves persistence unperformed. In two isolated synthetic sessions, observe both successful responses, allow the seeded background save to complete, and inspect whether the second session can see the first draft. |
| Locale-specific values | Enter the same toy decimal in each declared locale's notation, then inspect the recorded numeric value rather than only the display. List unsupported locales as untested. |

The browser rows are handoff criteria, not outcomes. Keep release readiness open where a required assertion has no observation.

<a id="change-compatibility-and-suite-audit"></a>

## Local change acceptance checks

From the checkout root, use Node 22.13 or newer with `node:sqlite` enabled:

```sh
node --test test/research-code-testing/change-compatibility-and-suite-audit.test.mjs
```

The following are expected results, not observed acceptance. The replay uses only fictional records and an in-memory SQLite database. Diagnostic hashes bind the JSON results; record the checkout revision and the exact hashes of the files used when accepting a run.

| Fixture | What to verify |
| --- | --- |
| Rename reconciliation | Preview all three approved call changes and list the excluded quoted literal separately. A partial application leaves `c.js` unresolved; a complete application leaves no unresolved call. Both runs retain the excluded literal in `note.js` and bind the before/after snapshots. The one-token file grammar is not a source parser; no source is evaluated or edited. |
| Mixed-version records | The legacy reader still reads its original receipt and rejects v2; the new reader handles both versions but rejects v2 without units. A missing v1 unit appears as `unknown` in the read view, not in the original receipt. Migration preserves receipts and provenance; a broken reversal blocks the release and names `r-a` at revision `a-01` and the lost field. |
| Participant/visit migration | Preflight rejects duplicate participant IDs (join counts `2,2,1`), a dropped referenced column, and a text-valued rename that violates both consumer contracts. The safe rename uses explicit aliases for old and new consumer views. It preserves one join per visit, the per-participant counts `2,1`, the query rows, and foreign-key integrity; reversal reproduces the logical pre-migration digest. |
| Filter behavior | Flag the seeded fixed-wait and shared-state choices. Each probe starts with its own cache. Either fixture order exposes stale second-filter results despite a green shape check; keying the cache by filter returns the expected state in both orders. No real browser, timing measurement, build pipeline, or unwired integration is tested. |
| Suite audit | Replace the load-only and retry-only tests, keep the protected calculation and sole lineage assertion, and remove the response-shape duplicate only while the surviving same-path assertion catches the same fault. Preserve both retry attempts. The one-line marker shows that reaching a line does not assert its missing-input result: with unchanged scope the added assertion catches the seeded wrong outcome. Decline coverage comparisons across revisions. This marker does not measure native runner coverage. |

For the existing orphan and rollback case, reuse the targeted checkout command rather than duplicating that migration:

```sh
node --test --test-name-pattern="F1 migration: seeded joins" test/research-code-testing/migration-rollback-and-assertion-replay.test.mjs
```

Expect the duplicate and orphan candidates to be rejected and rolled back, with the original queries still returning their expected rows and totals. The valid forward and reverse case should preserve the intended multiplicities and restore those rows and totals. Neither SQLite fixture establishes production migration safety.

<a id="migration-rollback-and-assertion-replay"></a>

## Migration and regression fixtures

From the repository checkout, use Node 22.13 or newer (with `node:sqlite` enabled) and run:

```sh
node --test test/research-code-testing/migration-rollback-and-assertion-replay.test.mjs
```

The test uses an in-memory SQLite database and small, self-contained JavaScript fixtures. It requires no real dataset, external dependency, or R runtime. The `node:sqlite` experimental warning on Node 22.17 does not imply a failed check. To replay the existing join-count check separately, run `node --test test/research-data-quality-audit/scripts/check-join-grain.test.mjs`; that check verifies declared key counts, not row contents or rollback.

### Fixture contracts

The IDs below are the criterion SHA-256 prefixes in bundle `B-c7ca0a86d348812d`. For a replayed unit, the test prints a stable SHA-256 of its JSON evidence with distinct `original` and `consolidated` fields. That hash binds the recorded output, not the truth of any claim outside this fixture.

| Criterion | Original witness | Consolidated witness |
| --- | --- | --- |
| `dd329407` | Compare ordered join rows and group totals before and after SQLite migration. Reject the injected duplicate with multiplicities `2,2,1`. Roll back the rejected transaction and check the pre-transition queries. | Also reject the injected orphan with multiplicities `1,1,0`. Verify one match per observation on forward migration, and exact restoration of rows and totals on reverse migration. |
| `c4613176` | **Not run.** The frozen R package was not installed, exported result was not observed, and help coverage was not assessed. | **Open.** Requires a separately authorized offline install into an empty local library, then independent observations of the known export result and missing required help. |
| `163f0e79` | On the old conversion rule, `2 s` yields `2` instead of `2000 ms`. The same assertion and the existing millisecond and zero cases pass on the candidate and refactor. | Replay all three revisions and reject a missing-dependency setup failure with no assertion executed. |
| `1aeafcf1` | The missing-dependency run has no checks. With setup complete, the old rule gives `2` for `2.5` instead of `3`; verify the candidate and record the passing refactor disposition. | Require exactly that red discrepancy, both greens, and a separate setup-error status. |
| `3e1418f6` | **Open.** The R toy package/testthat run and package-load failure were not observed. | The Node-only missing-value rule replay detects old count `3` instead of `2`, verifies candidate and refactor greens, and rejects synthetic setup failure. It is not an R package result. |
| `638586d3` | The old validator accepts `-1`; the candidate and refactor reject it with the same assertion while continuing to accept `0` and `3`. | Require that red/green pair, passing refactor, and no credit for a missing dependency. |
| `992aee79` | The frozen denominator check detects old denominator `3` where exclusion requires `2`; the candidate gives `2`. | Verify refactor green as well as candidate green, and reject setup failure as red. |
| `b19715be` | Check the literal fixture and revision pins before executing the same frozen assertion: the old code yields `3000` instead of `30`, the candidate yields `30`, and missing setup yields no assertion result. | Also check the pinned refactor is green with the same assertion. |

The migration exercises only the seeded schema and queries, not a production datastore or query plan. The regression revisions are local fixture functions, not external checkouts. A red result comes from the anticipated assertion discrepancy after successful setup; an unexpected execution error fails the test instead of serving as regression evidence.

<a id="mobile-empty-state-and-caution"></a>

## Retest the empty state and mobile caution separately

A chart can pass a keyboard disclosure check while the surrounding results page still withholds information or traps a user in an empty result. Treat the empty-state explanation, caution, chart, and recovery action as four separate checks.

From the skill directory, use a trusted, preinstalled Node.js 22 or newer:

```sh
node scripts/check-mobile-empty-state-and-caution.mjs original
node scripts/check-mobile-empty-state-and-caution.mjs retest
```

The checker accepts only the two named first-party synthetic component fixtures. It does not load a page, start a browser, or take user-supplied paths. Each report identifies its exact fixture and includes the 390 px and 1024 px model results. Exit 0 means the replay completed; the individual statuses identify which checks failed.

| Synthetic fixture | Exact fixture SHA-256 | Empty explanation at 390 px | Uncertainty note at 390 px | Chart disclosure at 390 px | Clear filter at 390 px |
|---|---|---|---|---|---|
| `original` | `f0c42f9a0d9f9e52e9eea332e837742f8b139322d53a8bf8d57f66fb2121b09e` | Missing | Hidden | Pass | Reachable |
| `retest` | `f858c31617a32474a0fe5423620bd3367b8151e70d46fc80375f7fdadd6ba72f` | Correct | Still hidden | Pass | Skipped |

### Steps and expected results

1. Start with the populated page at 390 CSS px. It shows one row, “Creek A.” Focus `#filter` and enter `no-such-creek`. Verify there are zero rows and no stale result. On `original`, `#empty-status` has no explanation; on `retest`, it reads “No matching readings. Clear the filter to show all readings.” Verify the text, not just the absence of rows.
2. Check `#uncertainty-note` on that filtered page without relying on the chart. The declared text (`Estimates have high uncertainty.`) is hidden at 390 px in both fixtures. At 1024 px the note is shown on the same filtered state, so the narrow failure is not missing copy across all widths.
3. From the focused filter, press Tab once to focus `#chart-data > summary`. Press Enter to open the disclosure; press Enter again to close it. This task passes in both narrow fixtures and says nothing about the caution or recovery.
4. From the closed disclosure on narrow `retest`, press Tab. Focus goes to `#after-results`, skipping `#clear-filter`. Enter there leaves `no-such-creek` in the input and the results empty. As positive controls, the same Tab and Enter at 1024 px on `retest`, or 390 px on `original`, focus Clear filter, clear the input, and restore “Creek A.”

The original check flags both the unexplained empty state and the lost mobile caution despite the passing chart task. The active retest clears only the empty-state explanation finding. The consolidated narrow check retains the hidden note and flags keyboard recovery separately: telling users to clear a filter does not make the action reachable.

These are model results, not browser, device, or assistive-technology observations. No renderer was selected or run. For a live check, use an explicitly selected, trusted preinstalled browser with a disposable offline profile and an exact pinned first-party synthetic build. Verify computed visibility, actual focus and activation, and restored rows before closing either remaining finding. No conformance or release assessment follows from this replay.

<a id="mobile-keyboard-observed-proof"></a>

## Observed mobile keyboard proof

**Finding:** The chart control worked by keyboard, but the filtered-results journey did not. At 360 CSS px, the empty state gave only a count, the uncertainty caution disappeared, and Tab skipped the visible recovery button.

### Reproduce and compare

Use only the pinned first-party synthetic fixture (SHA-256 `f01e2f271b7e6d91e85077ffba075b317e0d66275ab469cc0993e79f097add2b`). The recorded run used explicitly selected, preinstalled headless Chrome `158.0.8127.88`, a fresh disposable profile, a local data page with no external assets, and an offline renderer (`navigator.onLine === false`). Do not use a personal profile, remote URL, or browser download. Without an opted-in trusted browser, leave the rendered check unverified; a skip, CSS review, or model result is not a browser observation.

| Step | Observed in Chrome |
| --- | --- |
| At 800 × 800 CSS px, inspect the caution. | `Caution: synthetic estimate; uncertainty is not quantified.` Computed `display: block`; one client rectangle. |
| Change the viewport to 360 × 800 CSS px. From initial body focus, press **Tab** to **Filter to unmatched cohort**, then **Enter**. | The results area rendered only `0 results`. The explanation had no client rectangles. The caution computed to `display: none` with no client rectangles. |
| With the filter applied, press **Tab** to **Show chart value**, then **Enter**. | The document's active element was the chart button. Enter revealed `1 of 4`, which had a client rectangle. This is a pass for that chart control, not for the journey. |
| Press **Tab** once more, then **Shift+Tab** once. | Focus moved to **Next section** and back to **Show chart value**, skipping **Clear filter** in both directions. The recovery button was enabled, computed to `display: inline-block`, and had a client rectangle, but was absent from the sequential keyboard path. |

**Before accepting the journey:** Explain why no results match and how to recover, keep the uncertainty caution visible at narrow widths, and restore **Clear filter** to the natural Tab order. Then verify that keyboard activation actually clears the filter. The receipt covers this fixture, browser, viewport, and keyboard sequence only; it is not evidence about a production page, a physical mobile device, a screen reader, or other browsers.

<a id="native-observed-narrow-report"></a>

## Narrow report browser journey

Use this checkout-only acceptance test to detect seeded report defects that a figure or source audit alone cannot see. The test has one fixed, synthetic HTML build and uses a real local headless Chromium process; it does not test a deployed report.

### Run from the repository root

Set `AIO_TRUSTED_CHROMIUM` to the fully qualified local path of a trusted, preinstalled Chromium executable. Set `AIO_CHROMIUM_SCRATCH` to an existing fully qualified local directory reserved for disposable output. Then run:

```sh
node --test test/research-code-testing/native-observed-narrow-report.test.mjs
```

Without both settings the test is skipped, not passed. The runner uses a fresh profile, a private DevTools pipe (no listening port), a pinned local page and offline browser targets. There is no personal profile or live data fetch. The load failure is seeded with a pre-aborted request to a fixed local `data:` URL. The runner removes only the temporary directory it creates.

### Expected receipt

The test prints a JSON diagnostic with the HTML SHA-256 (`26fe2cdb1bc1357827cd903fdebce64b62272e5635e2be26cf277c9d73b3f05b`), Chromium product and revision, viewport, actual focus sequence and results. It compares 390 × 850 CSS pixels with a fresh 1,000 × 850 CSS-pixel view of the same build. `Tab` and `Shift+Tab` traverse in both directions; `Enter` activates the focused control. The test checks browser-reported trusted key and click events, not scripted focus changes.

| Criterion key | Expected at 390 px |
| --- | --- |
| `9856f745cb5f` | From a fresh load, press `Tab` then `Enter` on **Load details** (`#fetch`). The panel is present but blank, without a label or status message, after `AbortError`. The next `Tab` lands on `#chart-summary`, not **Restore cached result** (`#retry`); the reverse path also skips recovery. A separate pointer activation restores the local cached value. |
| `17c7a26a686c` | After inspecting and collapsing the chart, tab to `#row-a`, then `#row-b`. A remains selected; B is focused but not selected. Their computed indicators match, while idle C differs. Pressing `Enter` does select B: the blocked task is identifying focus independently of selection, not changing selection. |
| `a38749352c39` | The figure retains its labelled 3-of-8 value and its summary opens and closes with `Enter`. In the same view `#uncertainty` has no visible box, and B has no distinct focus indicator versus selected A. At 1,000 px the note is visible and the indicators differ. |
| `46923fcfda82` | With `#chart-summary` focused, press `Enter` twice to open and close the chart reading. The next `Tab` goes directly to `#row-a`; `Shift+Tab` from A returns to the summary. Neither **Open chart source table** (`#source`) nor **Reopen caveat** (`#reopen`) is reached. Both work via separate pointer activations; at 1,000 px they open from the keyboard. |

The wide control should produce none of the listed blockers. A passing test means the narrow defects were observed as expected; it does **not** clear release readiness. Focus appearance here is a computed-style comparison, not a visual or contrast audit. Manual retesting, assistive technology, real users or rights observations, other browsers and physical mobile devices remain not run.

<a id="native-observed-survey-navigation"></a>

## Native survey and archive navigation

Run the checker from a source checkout with Node and a trusted, preinstalled Chromium executable. Set both variables explicitly. Use a disposable local scratch directory that already exists, not a browser profile. For example, in PowerShell (replace the sample paths with your local paths):

```powershell
$env:AIO_TRUSTED_CHROMIUM = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\path\to\disposable-scratch'
node skills/research-code-testing/scripts/check-native-observed-survey-navigation.mjs
```

The source checkout also supports the same grouped check with `node --test test/research-code-testing/scripts/check-native-observed-survey-navigation.test.mjs`. The test skips when both variables are unset; a partial or invalid selection fails. The checker itself requires both variables. Use an offline environment. The checker opens two fresh, separate headless Chromium profiles, blocks HTTP(S) and WebSocket requests in the fixture targets, and drives keyboard input over a private pipe. It generates only fixed synthetic files and removes only the scratch subtree it created. The receipt includes Chromium versions, viewport and theme settings, and SHA-256 hashes checked against the pinned fixture bytes.

### Expected evidence

| Criterion key | What the checker requires |
| --- | --- |
| `40fb3ace6314` | Locate the filter by Chromium accessibility role and name. A keyboard change persists when the first profile revisits the page; the second profile still shows the unfiltered items with no stored filter. |
| `6f7456c19bf1` | The Methods page renders and the local specimen image loads. Tab reaches the Results link and Enter opens Results. A missing anchor fails navigation even when the page and image render. The intact link reaches the intended anchor. |
| `548cb028b79b` | The image loads at 120 × 60 CSS pixels and fits without horizontal overflow at 390 × 800 and 1024 × 800. At both widths the wrong fragment fails and the correct one passes. Screen-reader review is recorded separately as not run. |
| `208a103f5655` | With Skip keyboard-focused, the outline remains 3 CSS pixels in the light control and healthy dark control; the dark fault removes it. The French control shows and exposes `Passer`; the fault still shows `Passer` but exposes `Skip`. The receipt routes the findings to the questionnaire UI/theme and localization owners, respectively. |
| `3cb890dac275` | The page-load-only smoke check passes both archive variants, so replace it. Keep the navigation check and remove its duplicate only when both independently catch the missing target. Keep the sole calculation-and-lineage guard: it expects mean `5` with input IDs `pilot-a,pilot-b`, rejects mean `2`, and rejects the wrong lineage even when the mean stays `5`. |

The grouped Skip check separately expects a trusted keyboard activation to reach Question 2. It must reject the seeded route to Question 3, and in both branches the response field must remain absent immediately and on revisit. A separate Answer activation writes one response and confirms the storage check can see it on revisit.

These are expected assertions, not run results. The check does not establish behavior for other browsers, a manual keyboard pass, a screen reader or other assistive technology, real participants, or rights. A launch, timeout, or fixture error is a failed run, not evidence that a seeded defect was detected.

<a id="owned-test-gate-coverage"></a>

## Test gate coverage for a synthetic study

A passing unit test is not evidence that the input schema rejects malformed data or that an independent computation can reproduce a result. Record those checks separately and reject a plan that omits or skips either one. A passing gate also does not establish that requirements outside the gate are enforced.

### Run the example

From the skill directory, run these built-in Node commands. The checker accepts only its fixed seed and plan names; it takes no input paths or shell commands.

```sh
node scripts/check-owned-test-gate-coverage.mjs evaluate healthy
node scripts/check-owned-test-gate-coverage.mjs evaluate schema-violation
node scripts/check-owned-test-gate-coverage.mjs evaluate changed-result
node scripts/check-owned-test-gate-coverage.mjs evaluate healthy unit-only
```

The first command exits `0`. The next three exit `2` with structured failed-gate evidence. Exit `1` is a usage or execution error, not evidence that a check detected its intended defect.

### What the checks establish

| Seed or plan | Observed result |
| --- | --- |
| `healthy` | The unit check and input schema pass. A separate Node process recomputes the exact total `5` from the three pinned integer scores `2`, `-1`, `4`, without using the reported value or the unit test's sum helper. The gate passes. |
| `schema-violation` | The unit check passes, but the local schema rejects `rows[0].score` because it is a string. The rerun and split check are blocked rather than reported as failures. |
| `changed-result` | The unit check and schema pass, but the valid seed reports `6` and the rerun still computes `5`. This deliberately fails the reproduction gate. |
| `unit-only`, `without-schema`, `without-rerun` | The unit check passes, but each plan is rejected. Omitted gates are recorded as `not-configured`. |
| `skip-schema`, `skip-rerun` | Either required gate can be listed in the plan but not run. The plan is rejected and the check is recorded as `skipped`, not missing or failed. The optional second-runtime portability check is separately `skipped` even in successful runs. |
| `version-mismatch` | `version-alignment` checks exact equality with contract version `1.0.0`. Seed version `1.0.1` fails that check and blocks the gate (exit `2`); a successful rerun cannot override it. |
| `split-overlap` | `dataset-steward` owns the split rule in this toy example. The healthy seed passes and the regression seed fails on `p01` appearing in both train and holdout. |

The seeded required dependency boundary has no check: it is advisory-only and `unverified`. The required deletion policy is likewise `unverified`: both owner and check are missing. Neither rule is part of the executable gate. A passing synthetic gate leaves both open. No data is deleted.

### Evidence scope

Each seed's exact JSON bytes are pinned by a literal SHA-256 in the checker and independently asserted in the repository tests. The child process reads the same pinned input and reports its digest with the recomputed total. This is a second implementation of the arithmetic in a separate local process, not verification by a second person, CI provider, machine, or environment. The examples exercise a local fixture schema and toy plan records, not an external schema validator, a CI workflow parser, actual dependency or deletion controls, or release or service rollout.

Repository checkout verification (from the repository root): `node --test test/research-code-testing/scripts/check-owned-test-gate-coverage.test.mjs`. Observed on Node `v22.17.0`, Windows x64: eight tests passed, zero failed or skipped by the test runner. The `skipped` check results in the gate reports are separate from the test-runner count.

Evidence revisions (SHA-256 of file bytes):

- Checker: `db4a6b78833fe3fc8168838aff7f53c0ba3946e9859b4e8ed22252f8c7257dda`
- Repository tests: `b57d253e265ab6af4a48d8ceb2d250508fdbbc1a85f159e3cbf2b7b989b99a45`

<a id="property-mutant-and-worker-fault-checks"></a>

## Bounded research code fixtures

From the repository checkout root, run `node --test test/research-code-testing/property-mutant-and-worker-fault-checks.test.mjs`. The latest focused run passed eight checks. All inputs are synthetic; no external runtime, worker process, provider, or network service is needed. Test diagnostics retain the witnesses and observations. An intentionally incorrect calculation is a negative control, not a defect found in production code.

### Generated inputs and serial progress — `F-0d70c51df72b9778`

Each generated-input check restarts at `0x41c0ffee` and samples 32 inputs. Diagnostics list zero-based executed, discarded, and negative-control mismatch IDs. Each generator is also tested with an impossible precondition: 0 executed, 32 discarded, and a rejected run. Shrinking checks single deletions, not a general proof of minimality across different inputs.

| Unit | Original check | Consolidated evidence |
| --- | --- | --- |
| `964875be…` | The integer sum agrees across every permutation of each eligible vector. Only 32 vectors of length 0–5 from integers −3 to 3 were sampled, and vectors of length below 2 were discarded. | 18 executed, 14 discarded. The first-item negative control gives `2` versus `-2` on the minimized witness `[2,-2]` and its reversal. The all-discarded run fails. |
| `d1ea5507…` | Single synthetic rows use one to three cells from `''`, `a`, and `b,c`. Some rows contain both an empty cell and a quoted comma. The source cell arrays supply the oracle; all 32 valid case IDs ran. | 32 executed, 0 discarded. Splitting the minimized row `"b,c"` on commas gives 2 cells instead of 1. The toy quote-aware parser recovers the source array on all executed rows; the all-discarded run fails. This is not a general CSV parser. |
| `dd9cdb68…` | Seeded paired lists include equal and unequal lengths. The minimized mismatch `[[-1],[]]` is rejected by the strict counting rule; truncation instead returns `0`. | 30 executed, 2 discarded (both lists empty). Neither single deletion can preserve the mismatch. The all-discarded run fails. |
| `675203f6…` | The finite queue retries `b` after a transient failure and completes `a,b,c`. Completed counts are `0,1,1,2,3`. A retry cap of zero stops at the transient failure with only `a` in the output. | Poll exhaustion also returns partial output, but has its own status. An absent poll cap is rejected. Concurrency is inapplicable to this serial replay. |

### Reused queue and separate boundary checks — `F-89d6b8c6ea4030ec`

| Unit | Original check | Consolidated evidence |
| --- | --- | --- |
| `adac8cb1…` | The synthetic worker record has no poll cap; that omission is reported even though a separate replay with a supplied cap terminates in four attempts. Concurrency is inapplicable for this serial worker. | Reuses the first fragment’s queue and the same transient failure: progress is `0,1,1,2,3`. The cap used to bound the replay does not repair the worker record. |
| `df041348…` | In a seeded, interleaved two-worker simulation, `w0` stops after committing partition `a` but before acknowledging it. `w1` retries `a` and completes all outstanding work. | Results reconcile to exactly one row for each partition: `a=6`, `b=7`, `c=8`. Duplicate and missing rows are rejected. The simulation does not establish real thread safety, durable persistence, or distributed recovery. |
| `ddecd96b…` | The local numerical suite consists of the UTF-8 bytes `[[9,10],[6,10],[8,10]]` with no trailing newline. Ratios above, below, and exactly at `4/5` are evaluated separately using integer arithmetic. | `9/10` accepted, `6/10` rejected, `8/10` ambiguous. Both a newline-only edit and a value edit fail the SHA-256 check before classification. Pinned digest: `f7503ff8827dad7bd4e1dc80502cf332c2e56775727d564a3f68469c3a2630de`. |
| `8a7f2a5b…` | Replay the seeded input `[0,-1,-2]` from frozen JSON and from an independent local map. Computing the sum of squares gives `5` with either adapter. Explicit filesystem and network attempts hit throwing stubs; none perform I/O. | Both adapters preserve the result. The restricted script runner rejects the static `fixture-provider` import before evaluation. It checks only these fixture boundaries, not arbitrary JavaScript isolation or production provider wiring. |

### Verification scope

This local replay checks only the synthetic fixtures above. No upstream sources were read or executed, and the replay does not provide external verification.

<a id="revision-bound-test-gate-history"></a>

## Revision-bound test gate history

A green wrapper or an old assertion does not verify a required check for the current candidate. Record the criterion definition, its revision and digest, the candidate, and what actually happened to the check. Keep missing coverage distinct from a check that ran and failed.

### Inspect the held examples

From the skill directory:

```sh
node scripts/check-revision-bound-test-gate-history.mjs job-history
node scripts/check-revision-bound-test-gate-history.mjs changed-units
node scripts/check-revision-bound-test-gate-history.mjs consolidated-retired-and-scanner
```

The checker accepts one fixed case name from the tables below. Exit `0` means it interpreted the held input, not that a gate passed. Exit `1` means invalid usage or a pin mismatch. Each input has its own SHA-256 of its serialized JSON in the checker and in the repository tests. The example takes no input paths or executable commands.

### Original cases

| Case | Expected observation |
| --- | --- |
| `job-history` | Queue, setup, and run are separate durations in seconds. The warm-to-warm pair moves from `7/5/30` to `3/4/20`, so the claimed savings are `4/1/10`. The cold-to-warm pair is excluded; the two scheduled receipts with the same failure remain visible. |
| `retired-and-scanner` | The retired regression fixture has no replacement. The scanner setup failed, the scan did not run, and findings are unknown (`null`), not zero. Both rows stay open. |
| `path-omission` | The wrapper passes, but path selection omitted the required check. Its row is open with `coverage-missing`. |
| `runtime-filter` | The leakage check maps to the exact definition and candidate but was filtered during the run. A green receipt for the other candidate does not count. The current row is open with `not-run`. |
| `partial-checklist` | Five criteria have four mapped checks: three passed, one is `planned-only`, and the fifth criterion is `unmapped`. The gate stays open. |
| `changed-missingness` | The same criterion ID now permits 2 rather than 10 missing values per 100 rows. The v1 green receipt observed 8 per 100 and has a stale definition binding. It does not verify v2. |
| `changed-units` | The same criterion ID changes from seconds to milliseconds. The v1 green seconds assertion has a stale definition binding. The matching v2 check is only a proposal; neither verifies the current criterion. |

### Consolidated cases

| Case | Expected observation |
| --- | --- |
| `consolidated-unit-only` | Only the unit check has a passing receipt. The seeded schema-rejection and independent-rerun gates both stay open. |
| `consolidated-retired-and-scanner` | A separately pinned example leaves the fixture without a replacement and scanner setup failure open. No clean scan result is inferred. |

### Evidence scope

The checker reads held synthetic receipts only. It does not run a scanner, target, path selector, schema validator, independent rerun, or pipeline. The history figures apply only to the matched example pair. For a separate exercise that actually computes on a local toy fixture, see [Test gate coverage for a synthetic study](#owned-test-gate-coverage).

Repository checkout verification: `node --test test/research-code-testing/scripts/check-revision-bound-test-gate-history.test.mjs`. Observed on Node `v22.17.0`, Windows x64: 10 passed, 0 failed, 0 skipped. SHA-256 of the verified file bytes:

- Checker: `63d962a5f09685b48169125c43c6f4a6bfbf7eb10041184cd2e3c904ad519b37`
- Repository tests: `f09a1857d06d2cc53498ab9e13fe14a7eb8a935ca0846846242afa704f10c059`

<a id="stateful-replay-fault-matrix-and-port-contract"></a>

## Local research-code acceptance replay

From the checkout with Node.js 22 or newer, run:

```sh
node --test test/research-code-testing/stateful-replay-fault-matrix-and-port-contract.test.mjs
```

This is a proposed replay, not an observed run. The fixture uses fictional records and no network or providers. It invokes only the existing first-party weighted replay with a fixed case name; that checker is expected to exit `1` for rejected equivalence after **both** batches complete. The shared test asserts the distinction rather than treating the checker exit as either a crash or a pass.

| Criterion | Expected local witness |
| --- | --- |
| `63d239cd` | For the same declared revised path, a missing explicit load uses whichever batch was preloaded; with nothing loaded it cannot compute a sample. Explicit reload yields the same revised sample from all three initial states. Native lint and runtime are `not-run`. |
| `84e11a7c` | See the [consolidated weighted batch replay](#independent-expected-output). Reject equivalence when the sample IDs differ, even if the means match. Paths are in-memory labels, not filesystem or Stata evidence. |
| `2e94a392` | Give both estimator suites the same frozen input and fault variants. Both catch a sign flip; the stronger assertion adds detection of the denominator substitution (`6`, not `4`). |
| `65c5d268` | The prior suite records one caught sign, one missed denominator, one fixture-equivalent arithmetic no-op, and one invalid setup. The revised suite records two caught, no missed, one equivalent and one invalid. Invalid and equivalent do not count as caught. |
| `68480d40` | Pin the local fictional source revision and exact expected-output bytes separately. The port agrees on the two counts but changes positional array → named input and scalar → named result. The old call shape fails, and full parity is withheld. |
| `5882744a` | A component build accepts the fixture records; both cold selections are correct. In both filter orders, the selected label changes but the warm result stays at the first total. The task fails and the unwired integration stays `untested`. This is not a web build, browser, or service test. |

### Native R cases left open

- `c4613176`: **Not run.** A separately authorized offline run must prove that the target library starts empty, install a pinned fictional R package there, and check the exported result and required help entry independently. An install or load failure is not proof of missing help. Do not infer installation, an exported value, or help coverage from this replay.
- `3e1418f6`: **Native run not observed.** For the existing Node-only missing-value contrast, use `node --test test/research-code-testing/migration-rollback-and-assertion-replay.test.mjs` from the checkout. It distinguishes the old assertion discrepancy from missing setup and checks the candidate and refactor using the same assertion. Keep the exact unit open until a native package run logs the same intended red and both greens, with any package-load failure identified separately and no assertion credited for it.

<a id="test-boundary-substitution-coverage"></a>

## Test boundary substitutions

Credit a test only for the behavior it exercised. A helper can verify export bytes without exercising the command, the filesystem, or the host’s save dialog. Record the acceptance criterion, test level, exact input and test revisions, observed assertion, and any bypassed or substituted boundary. Treat planned checks as unverified and unavailable runtimes as blocked, not as passing tests.

### Replay the local cases

From the package root with Node.js 22 or newer:

```sh
node skills/research-code-testing/scripts/check-test-boundary-substitution-coverage.mjs evaluate exclusion
node skills/research-code-testing/scripts/check-test-boundary-substitution-coverage.mjs evaluate shared-gate
```

The checker accepts only the case names below. Each case has its own pinned synthetic input bytes. The report gives `inputSha256` and `checkerSha256`; `planned-check` also gives the reused split checker's revision and seed digest. An `observed` row exposes a value for comparison with an independent expectation. Exit 0 means the replay completed, not that every criterion passed or that the work is ready to release.

| Case | Observed on the pinned fixture | Still needed |
|---|---|---|
| `exclusion` | Export unit returns the exact CSV for permitted values `2`, `4`. | A negative fixture with mixed permitted and withheld rows; assert that allowed rows are present and withheld rows are absent before release. |
| `merge-identity` | A seeded change joins by position instead of key. Cardinality passes at two rows; the separate membership diagnostic fails for both `a` and `b`. | Check per-key group membership through the production merge path. A count assertion cannot cover that gate. |
| `risk-map` | Fixture checks detect split overlap `b`, a missing measurement at index `1`, and duplicate ID `a`. | The high-risk join remains blocked pending cardinality and unmatched-key checks. |
| `dialog-tier` | Export unit returns the exact CSV for `-2`, `5`. | Native save dialog is blocked; observe it and its result on the intended host. |
| `cli-substitution` | A direct helper call produces exact CSV for `2`, `3` through an in-memory writer. | Invoke the real command and inspect the resulting file. Neither the command entry point nor file output ran. |
| `planned-check` | The reused split check passes with no overlap on its pinned fixture. | The planned missing-value policy unit check did not run; the retired overlap fixture has no replacement. |
| `storage-delivery` | Calculation returns `5`; storage and delivery were both replaced with callbacks. Only the calculation gets coverage credit. | Verify a durable write and readback and a real delivery handoff and receipt. |
| `missing-runtime` | Export unit returns the exact CSV for `6`, `1`. | The target-runtime export is blocked in the fixture; verify it in the required runtime. This replay does not probe that runtime. |

The repository regression test that asserted these outcomes had SHA-256 `c58bb1408ab22759446fe3b5718b04566bae37595dc480a9ddc9e30fb190a966`. The corresponding checker file had SHA-256 `7df1f4a822e7d10c9fb82e95fdbbd0b639738fee2bc216a1e529d9069411a8b3`. Rerun and record new revisions when either changes.

### Shared gate: retired evidence and scanner setup

Run `shared-gate` separately from the behavior cases. It reports two open blockers: a retired fixture with no replacement and an injected setup exception before any scanner assertion. `findings: null` is no result, not zero findings. To clear the real gate, run a suitable replacement fixture and obtain a completed scan in the intended environment. The replay did not launch a scanner, exercise a native dialog, or access real storage or delivery.

<a id="testing-rules-and-execution-receipts"></a>

## Research code testing: focused local replays

From the checkout root:

```sh
node --test test/research-code-testing/scripts/check-testing-rules-and-execution-receipts.test.mjs
```

These first-party fixtures are synthetic controls. A passing test is evidence only for its exercised assertion. Record the checkout revision, exact fixture and checker hashes, command, status, and skipped boundaries separately when accepting a result.

### Defensive rule fixtures

- Opt in by declaring the fixture grammar, not by matching a pathname. Each nonblank record yields a fixture ID, original line number, rule ID (or skip reason), and status. Author a matched positive and negative pair before proposing a rule. Expect an unseeded `sample` finding and a literal-seed control in each of the JavaScript and Python fixture grammars. Do not infer support for another language or a computed seed. These line grammars are not parsers for full source files.
- `table-unit-v1` separates `emitTable` from `formatTable`: only the emitted table missing its `unit` field is a finding. Unsupported call shapes are `unchecked`; the helper is `out-of-scope`. A present field is not evidence that the unit is scientifically appropriate.
- `unit-mixing-v1` distinguishes dimension from scale. The toy worksheet maps `s` and `ms` to time, `m/s` and `km/h` to speed. Expect `36 km/h` to convert to `10 m/s`, speed plus time and seconds plus milliseconds to be findings, and explicit normalization to yield `2.5 s` in the scale-mixing control. Keep unsupported formulas visible as `unchecked`, never valid.

### Reuse: core and adapter boundary

The existing `F2 pure core` fixture has the two independent seeded local adapters (inbound data loaders), a common pure calculation, and a negative direct-import check. Reuse it rather than creating new adapters:

```sh
node --test --test-name-pattern="F2 pure core" test/research-code-testing/property-mutant-and-worker-fault-checks.test.mjs
```

The expected common result is `5`. The core receives a value from the caller, not an adapter import. There is no outbound I/O contract in this example; the throwing I/O sentinels mark intentionally unsupported paths. This is not evidence of production dependency enforcement or general-purpose isolation.

### Interruption and publication

- For the in-process job, only `complete` can publish a final value. Cancellation exposes no result. The replacement has a fresh task ID and records the canceled task ID and exact content-hashed checkpoint link; altered state or a different link is rejected. The checkpoint is recovery state, not a result. This does not exercise a service, durable checkpoint store, external cancellation, or parallel workers.
- The export fixture invokes only the fixed local Node entrypoint in a disposable directory. A complete export should return `0` with valid success JSON on standard output and no staging artifact. Invalid input should return `2`, diagnostics on standard error, no standard output, and no artifact. Injected interruption after an actual staging write should return `3`, no standard output, and a quarantine diagnostic naming `toy-export.partial.ndjson`; a retry cannot silently reuse or overwrite it. The run exercises Node streams, exit statuses and a local staging write; no shell signal, process crash, signal handler, or crash durability is covered.

### Fault-detection, retry and configuration receipts

- Require a healthy baseline before classifying variants. The weak positive-only assertion should catch the flipped sign but miss both the wrong denominator and the constant count. Separately record the no-op as equivalent on this fixture, the setup error as invalid, and the unreachable change as inapplicable. Neither equality on one fixture nor an error is proof that a mutation is safe or caught.
- Keep every attempt with its revision, order and fixture: prior all-pass, current ordered fail then retry pass, current isolated pass. Preserve the model's variability budget; report the comparison as `unstable` with attribution `unconfirmed`. Fixture work counters are not elapsed time. A retry pass is not a fix.
- Resolve the declared synthetic CLI, file and environment maps by key presence in that order. An explicit empty value wins; an absent value falls through. Record the effective value and layer for the one known nonsecret key. An undeclared ambient candidate is flagged by key only and never used as input. There is no read from the actual process environment.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Observed mobile keyboard proof](#mobile-keyboard-observed-proof)
- [Bounded research code fixtures](#property-mutant-and-worker-fault-checks)
- [Migration and regression fixtures](#migration-rollback-and-assertion-replay)
- [Local anomaly replays and browser handoff](#anomaly-replay-and-browser-handoff)
- [Research code testing: focused local replays](#testing-rules-and-execution-receipts)
- [Local change acceptance checks](#change-compatibility-and-suite-audit)
- [Local research-code acceptance replay](#stateful-replay-fault-matrix-and-port-contract)
- [Narrow report browser journey](#native-observed-narrow-report)
- [Native survey and archive navigation](#native-observed-survey-navigation)

<a id="weighted-batch-state-replay"></a>

## Weighted batch state replay

Use this fixture to check a keyed merge, a missing-value filter, and a frequency-weighted mean. Check which rows contributed as well as the estimate: two completed runs can have the same mean and sample size but use different observations.

From the package root with Node.js 22 or newer, run the [bundled checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs):

```sh
node skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs original
node skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs consolidated
node skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs duplicate-key
```

Each command emits one JSON receipt to stdout. Exit `0` means the single batch completed. Exit `1` is deliberate for the second and third commands: the comparison rejects equivalence in the second, and the merge fails in the third. Inspect the receipt to distinguish them. Exit `2` means invalid arguments. The checker accepts only the three fixed case names, not paths, commands, or external data.

### Independent expected output

- **Original:** Join one to one by ID; the weight table starts with `b` then `a`, so a positional join would give the wrong estimate. Match `a,b,c,d,e`, report `f` as left-only and `g` as right-only. Among matches, drop `c` (`null`) and `d` (tagged missing `.a`) before applying the positive-value filter, which drops `e` (`0`). The sample is `a,b`. Frequency weights count copies, giving `(2 + 10 + 10 + 10) / 4 = 8`. Excluded rows contribute neither values nor weights.
- **Consolidated:** Rerun the baseline and a revision that renames `a,b` to `p,q` in both tables. The matched IDs must now be `p,q,c,d,e` in the revision, with the same exclusions and unmatched IDs. Both runs give `32 / 4 = 8` with two eligible IDs, but the sorted ID lists differ. Keep both completed results and reject equivalence.
- **Duplicate key:** A second weight row for `a` violates the one-to-one merge before any estimate. Record the failed batch with `result: null`; do not report a zero mean.

### Saved batch receipt

Compact readout of the local run on Node.js `v22.17.0`, receipt schema `1`, checker SHA-256 `df2b2b7316df4d1944694bc9775066a28059b72c2dc889ee5c397a6f1a185381`. Input pins hash UTF-8 `JSON.stringify` bytes of the corresponding fixed input object.

| Input | SHA-256 |
|---|---|
| Baseline | `1e1041cfa13033064b5dce55499c93becbdaa3793ace95be4ef6bc0154aca363` |
| Revision | `2ea4eb4df8fea5d1a7ef54781f4587d7481fecf560764eb728dad34629c30927` |
| Duplicate | `576d57c893c71c07b0fdc90433acf95143d70870d27a90793c9dc142267f2af2` |

| Case | Exit | Observed batch state |
|---|---:|---|
| `original` | 0 | Baseline completed; matched `a,b,c,d,e`; left-only `f`, right-only `g`; missing `c,d`, nonpositive `e`; sample `a,b`; frequency-weighted `32/4 = 8`. |
| `consolidated` | 1 | Baseline as above; revision completed with matches `p,q,c,d,e`, same unmatched IDs and exclusions, sample `p,q`, and `32/4 = 8`. Same mean: yes. Same sample: no. Equivalent: no. |
| `duplicate-key` | 1 | Failed with `duplicate merge key`; no estimate. |

This replay checks only the synthetic cases. It does not run Stata, a supplied script, or a real study batch, and does not establish runtime parity or cover other weight types.
