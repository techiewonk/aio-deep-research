# Compare held interface observation reports

This pilot compares two exact, local reports from a simulated interface scanner. It distinguishes a **persistent** observation, a **newly observed** one, and one **no longer observed**. Not observed does not mean verified fixed. If either report is unavailable, the comparison is **unknown**, even if observations are available for the other build.

## Run the synthetic exercise

Save the JSON example below as `comparison.json` in a scratch directory. From this skill bundle's directory, pipe that file to the [checker](../scripts/check-interface-observation-revision-delta.mjs), for example with `node scripts/check-interface-observation-revision-delta.mjs < /path/to/comparison.json` in a POSIX shell or `Get-Content -Raw /path/to/comparison.json | node scripts/check-interface-observation-revision-delta.mjs` in PowerShell 7. Use UTF-8. The checker reads stdin and writes a JSON receipt to stdout; it does not change either report or launch a scanner.

The example pins two different builds and report IDs to SHA-256 digests of the exact UTF-8 `reportJson` values (after decoding the outer JSON strings). The same scanner ID, scanner revision, and scope apply to both builds. The scope represents English and French consent-flow coverage for this example, not the entire interface. The inputs are first-party synthetic records, not evidence collected from an actual UI.

```json
{
  "schemaVersion": 1,
  "baseline": {
    "pin": {
      "buildId": "consent-ui-r1",
      "reportId": "simulated-run-01",
      "scannerId": "simulated-interface-scanner",
      "scannerRevision": "scanner-r1",
      "scopeId": "en-fr-consent-flow-r1",
      "sha256": "c3b06a7371f5226f273efe9a9166ef8e293f9b330096e415b0fea0d3a686c087"
    },
    "reportJson": "{\"buildId\":\"consent-ui-r1\",\"reportId\":\"simulated-run-01\",\"scannerId\":\"simulated-interface-scanner\",\"scannerRevision\":\"scanner-r1\",\"scopeId\":\"en-fr-consent-flow-r1\",\"observations\":[{\"id\":\"consent-continue-name\",\"kind\":\"accessible-name-mismatch\",\"locale\":\"en\",\"locator\":\"consent/continue-button\",\"expected\":\"Continue to questions\",\"observed\":\"Continue\"},{\"id\":\"consent-decline-clipped\",\"kind\":\"clipped-consent\",\"locale\":\"fr\",\"locator\":\"consent/decline-choice (320px viewport)\",\"expected\":\"Refuser et quitter\",\"observed\":\"Refuser et qu…\"}]}"
  },
  "current": {
    "pin": {
      "buildId": "consent-ui-r2",
      "reportId": "simulated-run-02",
      "scannerId": "simulated-interface-scanner",
      "scannerRevision": "scanner-r1",
      "scopeId": "en-fr-consent-flow-r1",
      "sha256": "afef4a692778d3f15f369c8524bd545ce46e7d792cb7785e75f19597c5a05064"
    },
    "reportJson": "{\"buildId\":\"consent-ui-r2\",\"reportId\":\"simulated-run-02\",\"scannerId\":\"simulated-interface-scanner\",\"scannerRevision\":\"scanner-r1\",\"scopeId\":\"en-fr-consent-flow-r1\",\"observations\":[{\"id\":\"consent-continue-name\",\"kind\":\"accessible-name-mismatch\",\"locale\":\"en\",\"locator\":\"consent/continue-button\",\"expected\":\"Continue to questions\",\"observed\":\"Continue\"},{\"id\":\"consent-saved-status\",\"kind\":\"unannounced-status\",\"locale\":\"en\",\"locator\":\"consent/confirmation-status\",\"expected\":\"Consent saved is announced\",\"observed\":\"Consent saved is visible but not announced by the simulated observer\"}]}"
  }
}
```

## Read the receipt

| Observation | Baseline | Current | Status |
|---|---|---|---|
| English Continue button: accessible name is `Continue`, not `Continue to questions` | Recorded | Recorded | `persistent` |
| French decline choice at 320 px: `Refuser et quitter` is clipped to `Refuser et qu…` | Recorded | Not in report | `no-longer-observed` |
| English consent confirmation: `Consent saved` is visible but not announced | Not in report | Recorded | `newly-observed` |

The checker pairs observation ID and locale, preserving observations and their locators on both sides. It refuses same-build or same-report comparisons, mismatched scanner identity/scope, duplicate observation identities within a report, and changed observation kinds for a matched identity. The bounded input accepts up to 256 KiB total, up to 64 KiB per `reportJson`, and up to 64 observations per report. Report JSON must round-trip through `JSON.stringify` without changing its bytes. Malformed input or a mismatched pin exits with code `1` rather than producing a receipt.

To exercise a missing report, keep its `pin` and set its `reportJson` to `null`. The missing side and every otherwise available observation are marked `unknown`; the other side's recorded evidence is retained. This is not equivalent to supplying an exact held report with an empty observation list. Exit code `0` means the receipt was produced, even if the comparison is unknown or observations remain open.

This exercise does not validate scanner coverage, reproduce an accessibility issue in a browser, verify a correction, or establish accessibility conformance. A correction needs a separate check of the exact revised build and the affected interaction, locale, and conditions.

## Grouped held report witness

Use `interface.records` under the [grouped held packet](interface-adoption-cohort-instrument-packet.md#interface-handoff) without copying or reordering it. For `baseline-report`, take the first two records; for `current-report`, take the first and third in that order. Build each report from `buildId`, `reportId`, `scannerId`, `scannerRevision`, `scopeId`, then `observations`; pin those exact serialized report bytes independently.

| Held observation | Receipt |
| --- | --- |
| `continue-name` | Persistent; current observed label is `Back`. |
| `consent-copy` | Newly observed, scope includes the French observation. |
| `save-status` | No longer observed, not verified fixed. |

Leave the current pin in place with null `reportJson` to exercise an unavailable current report: the comparison and both baseline observations are unknown. Appending one space to the current bytes without changing its pin must reject the input, not produce an absence. This is authored scanner-record evidence, not a browser capture, status-announcement observation, or manual/automation/device/AT retest.
