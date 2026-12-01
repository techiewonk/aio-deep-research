# Keyboard and recovery retest

Use this fictional rain-gauge supplement to separate source findings, interaction observations, and checks that did not run. The example covers named locators on three builds, not overall WCAG 2.2 conformance or release readiness.

## Run the local observer

Run `node scripts/check-observed-keyboard-and-recovery-retest.mjs` from the skill directory with trusted, preinstalled Node.js. Without browser opt-in, the observer checks only the pinned HTML source and reports `browser-not-run`; keyboard, plot, and recovery are all `not-run`.

To collect live interaction evidence, explicitly set `AIO_OBSERVED_RETEST_CHROMIUM` to the absolute path of a trusted, preinstalled Chrome or Chromium executable and `AIO_OBSERVED_RETEST_SCRATCH` to an existing local scratch directory. The observer uses a new disposable profile, file URLs, blocked network loads, and headless Chromium over a local pipe. It takes no HTML or receipt input. It sends browser input events instead of calling DOM `click()`, setting focus or values, or setting result text from the driver. It reads focus, visible text, and control state back from Chromium, and removes the temporary workspace afterward. The reported browser version, viewport, build digest and locators identify the scope of the observations.

| Build | SHA-256 |
| --- | --- |
| A | `c5aae7467ba73deea3badaf60a3a4d6787b102161fd6745a18c8a99fe5af4468` |
| B | `39fab76fdc73b5bc232495790e0b55e512dc977549e0dc0d8b5659baeef05f44` |
| C | `1d4fb20785ab86d9f22caf98675f847e6e0a194b8151ef6215e53b004d0daeab` |

## First case: main heading and Apply

- Inspect `#title` (1.3.1). A uses a paragraph for the main title; B replaces it with an `h1`.
- Tab to `#apply`, confirm focus, and press Enter. On A the expected keyboard failure is `#applied` remaining “Pending”; a pointer click is the control and should change it to “Applied.” On B repeat the keyboard action from a fresh page and expect “Applied.” A focused element alone is not a completed task (2.1.1).

## Second case: plot, heading hierarchy, and recovery

- On B, Tab to the summary under `#plot-data`, press Enter, read Dawn **2** and Dusk **8** in `#values`, and press Enter again to close it. C repeats this same task (2.1.1). This is one plot-disclosure task, not a test of every modality or every plot feature.
- Inspect `#daily`, a declared direct subsection of `#readings` (1.3.1). B marks it as `h4` under `h2`; C uses `h3`. This finding is about the declared relationship, not a general rule that any skipped level fails.
- Enter `8` at `#range` and keyboard-activate Save range. On B, `#range-error` says only “Invalid input.” The scoped task stops rather than guessing the valid setting. On C the visible text says “Enter 7, then choose Save range.” Follow that instruction with the keyboard and verify the message disappears and `#saved` reads “Saved 7.” This tests whether the fixture supplies an actionable correction (3.3.3), not whether unprompted users or assistive technologies will find it.

## Compare without erasing gaps

Only after a successful opted-in observation, compare each result at the same locator on the changed bytes. A → B should resolve `#title` and Apply, carry `#daily`, and introduce the recovery failure only if recovery passed on A. B → C should resolve `#daily` and recovery and keep plot disclosure passing. The reconciliation checker only classifies bound receipts; it does not operate the browser. Keep the plan and baseline receipt digests separately, and never treat a replay of B's receipts as evidence for C.

B's declared `currentColor` is outside the contrast probe's restricted grammar at `#scan-note`. This produces an actual parser limitation (`scan-failed`, no measurement), not an observed contrast failure nor a clean result. The annex reading-order task (`#annex`, 1.3.2) remains `not-run` on every build. Screen-reader behavior, broader keyboard coverage, visual review, and conformance are not assessed.
