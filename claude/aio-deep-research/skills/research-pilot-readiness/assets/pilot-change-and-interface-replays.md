# Pilot change and interface evidence exercises

Run `node --test test/research-pilot-readiness/scripts/check-pilot-change-and-interface-replays.test.mjs` from the source checkout root. For the held scanner reports, also run `node --test test/research-pilot-readiness/scripts/check-interface-observation-revision-delta.test.mjs`. These checks replay fictional records only. No participant, native browser, assistive technology (AT), or approval authority was consulted. A modeled pass is not a readiness or conformance verdict.

## F-cb6261cbd078018f: dialog and change register

Check the dialog name, initial focus and containment, Escape dismissal, and restoration to the exact opener independently. Keep the automated replay, the planned manual keyboard retest, and untested browser/AT combinations distinct.

Freeze the stop limit and reversion revision before review. Pending review or stale approval cannot admit the proposal. Keep the observed fixture retest separate from approval and plan. At or above the stop limit, direct reversion in the model only.

Rank by weighted impact and recurrence. Keep infeasible issues and reasons; select the first feasible issue and trace one versioned revision and pilot check back to unchanged source locators.

```json
{
  "dialog": {
    "build": "toy-dialog-r1", "opener": "open-help", "name": "", "initial": "dialog-close",
    "contained": true, "escapeCloses": true, "restored": "page-top",
    "manualRetest": {"status": "not-run", "plan": "Open via keyboard, tab inside, press Escape, verify focus returns to open-help on the tested build"},
    "untested": ["Firefox + NVDA", "Safari + VoiceOver"]
  },
  "survey": {
    "baseline": {"revision": "survey-r1", "confirmedInFixture": true, "cause": "Ambiguous unit in duration item", "locator": "toy-survey-r1#duration"},
    "proposal": {"item": "duration", "revision": "survey-r2"},
    "stop": {"metric": "unit-errors", "limit": 2},
    "reversion": {"revision": "survey-r1"},
    "pending": {"kind": "pending-review", "revision": "survey-r2"},
    "mockApproval": {"kind": "mock-approval", "revision": "survey-r2", "locator": "toy-review#decision-01"},
    "retest": {"revision": "survey-r2", "metric": "unit-errors", "value": 2, "locator": "toy-replay#survey-02"}
  },
  "weights": {"impact": 3, "recurrence": 1},
  "usability": {
    "issues": [
      {"id": "layout", "impact": 5, "recurrence": 3, "feasible": false, "rationale": "Layout component unavailable in the pilot fixture", "locators": ["toy-ui-r1#layout"]},
      {"id": "labels", "impact": 4, "recurrence": 2, "feasible": true, "locators": ["toy-ui-r1#duration", "toy-notes-r1#line-3"]},
      {"id": "hint", "impact": 1, "recurrence": 4, "feasible": true, "locators": ["toy-ui-r1#hint"]}
    ],
    "proposal": {"issueId": "labels", "item": "duration-label", "revision": "toy-ui-r2"},
    "pilot": {"revision": "toy-ui-r2", "locator": "toy-replay#ui-02", "check": "Locate duration unit", "outcome": "unit returned by fixture"}
  },
  "interview": {
    "issues": [
      {"id": "timing", "impact": 4, "recurrence": 1, "feasible": true, "locators": ["toy-transcript-r1#L5-L7", "toy-transcript-r1#L14"]},
      {"id": "examples", "impact": 2, "recurrence": 2, "feasible": true, "locators": ["toy-transcript-r1#L20-L23"]}
    ],
    "proposal": {"issueId": "timing", "item": "question-2", "revision": "toy-guide-r2"},
    "pilot": {"revision": "toy-guide-r2", "locator": "toy-replay#interview-02", "check": "Answer identifies a time frame", "outcome": "time frame present in fixture response"}
  }
}
```

## F-f9f0ab0a2c9d28c7: interface scenario replays

The slow-refresh trace checks whether the focused control disappears while loading and whether the completion event has an announcement. Check motion separately: the progress status should survive with motion reduced, but the decorative transition should not animate. The locale fixture checks both the right-to-left layout with expanded labels and the exact localized date string. Use the held scanner report comparison for the separate accessible-name, status, and consent findings; a finding absent from a later report is not verified fixed.

The skip-link and dialog trace is a modeled sequence for a named browser target, **not** a recording from that browser. To finish native verification on the pinned build, record browser version and platform, Tab through the page from a fresh load, activate the skip link, open the dialog, press Escape, and record where focus lands. Leave actual screen-reader behavior and unrun locale/device combinations untested. Do not infer conformance from either a replay or a keyboard-only retest.

```json
{
  "refresh": {
    "build": "toy-filters-r1",
    "frames": [
      {"atMs": 0, "phase": "ready", "focus": "category", "controls": ["category", "search"]},
      {"atMs": 100, "phase": "loading", "focus": "page-top", "controls": []},
      {"atMs": 2500, "phase": "complete", "focus": "page-top", "controls": ["category", "search"], "status": "8 results", "announcement": ""}
    ]
  },
  "locale": {
    "build": "toy-enrollment-r1", "locale": "ar-XB (RTL pseudo-locale)", "dir": "rtl", "device": "320px phone model",
    "consent": {"label": "[!! متابعة إلى الاستبيان بعد قراءة الموافقة !!]", "textWidthPx": 314, "availablePx": 280},
    "date": {"iso": "2026-08-17", "expected": "١٧/٠٨/٢٠٢٦", "observed": "08/17/2026"},
    "untested": ["ar-EG on Android", "ar-SA on iOS"]
  },
  "motion": {
    "build": "toy-filters-r1", "progressStatus": "Loading results", "reducedProgressStatus": "Loading results",
    "defaultTransitionMs": 240, "reducedTransitionMs": 240
  },
  "tabTrace": {
    "build": "toy-dialog-r1", "browserTarget": "Firefox (target only)",
    "tabOrder": ["skip-to-main", "open-help", "footer-help"], "afterSkip": "main",
    "dialogTabOrder": ["dialog-close", "dialog-cancel"], "afterEscape": "page-top",
    "screenReader": "untested"
  }
}
```
