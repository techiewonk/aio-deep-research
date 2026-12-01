# Local anomaly replays and browser handoff

From the checkout root, run the shared synthetic fixture with `node --test test/research-code-testing/scripts/check-anomaly-replay-and-browser-handoff.test.mjs`. It uses fixed fictional records and built-in Node modules. Neither test starts a browser, server, or background job. A passing test means the fixture distinguished its seeded outcomes; it does not attest to a delivered application.

## Localize an anomaly before interpreting it

1. Preserve the first input bytes and digest, candidate revision, and output before any intervention. Choose an oracle independent of the suspect transformation, including expected row IDs as well as totals.
2. Change only one thing per replay. Hold revision and transformation fixed to test changed input; hold input and revision fixed to substitute a formatter or a transformation. Keep the old and new records, not just the new result.
3. Resolve stack locators against the pinned candidate. An old locator can be a lead but is not evidence of cause. Reduce the failing input while preserving the mismatch, then substitute the suspected transform and compare both outputs with the oracle. Leave other transformations unconfirmed unless separately tested.
4. Replay an unusual value on the unchanged input. If it recurs and matches the oracle, distinguish it from a calculation failure. This says nothing about external validity or scientific interpretation.

| Synthetic case | Expected witness and interpretation |
|---|---|
| Changed input | `a=3, b=0` produces `3`; replaying `a=2, b=0` with the same calculation produces the expected `2`. The original is still in the receipt. |
| Dropped row | The result keeps total `2` but loses row `b`. Substituting the formatter changes the displayed bytes, not the missing row. Import selection and aggregation join remain untested. The old `sum` locator has no candidate match; a one-row `b=0` witness isolates the candidate's zero-dropping transform, not the stale locator. |
| Unusual total | `c=101` exceeds a toy watch threshold of `100`, repeats, and agrees with the hand-checkable oracle. The watch threshold flags review, not failure. |

## Keep browser observations separate from component checks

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
