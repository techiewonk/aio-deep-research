# Version-matched debugging evidence

A troubleshooting note is a lead, not a compatibility result. Review only supplied offline records. Record the tool, exact version, revision, and platform of the failing run; then assess each note on two separate axes: source authority and fit to that pin. Reject a mismatched workaround even when it comes from an official source and quotes the same error. Retain an exact match as a lead, even if it comes from the community.

Before checking compatibility, write down a small fixture's input and independently known answer. Keep compatibility **unverified** unless a local receipt names the same note, exact pin, fixture ID and input, reports the exact expected output, and points to the observation in the local log. Preserve the note locator and the proof locator separately. A passing receipt verifies only that fixture, not general compatibility or the accuracy of other notes. If the receipt is missing, differs, or has no proof locator, keep the exact note as a lead without claiming a pass.

The [offline checker](../scripts/check-version-matched-debug-evidence.mjs) exports `checkVersionMatchedDebugEvidence` for the record below. It compares data only: it does not run a candidate or a workaround, contact a service, or open locators. The reviewer is responsible for checking that the supplied receipt and its locator represent a genuine local observation. Use exact `major.minor.patch` versions and full lowercase 40-hex revisions in these records. Locators name a supplied log and a single numbered line (`name.log#L12`).

## Synthetic example: signed difference

Both notes report `sample order not recognized`. The official workaround is for an obsolete version. The community note matches the target. The known answer for input `candidate=2; baseline=5` is `-3` (candidate minus baseline), not `3`. The following are invented offline records; their locators are illustrative, not file links.

```json
{
  "target": {"tool":"toy-delta","version":"2.1.0","revision":"1111111111111111111111111111111111111111","platform":"linux-x64"},
  "notes": [
    {
      "authority":"official",
      "pin":{"tool":"toy-delta","version":"1.9.0","revision":"2222222222222222222222222222222222222222","platform":"linux-x64"},
      "locator":"official-notes.log#L7",
      "excerpt":"sample order not recognized; use baseline first"
    },
    {
      "authority":"community",
      "pin":{"tool":"toy-delta","version":"2.1.0","revision":"1111111111111111111111111111111111111111","platform":"linux-x64"},
      "locator":"community-notes.log#L12",
      "excerpt":"sample order not recognized; label candidate and baseline"
    }
  ],
  "fixture":{"id":"signed-difference","input":"candidate=2; baseline=5","expected":"-3"},
  "receipt":{
    "noteLocator":"community-notes.log#L12",
    "pin":{"tool":"toy-delta","version":"2.1.0","revision":"1111111111111111111111111111111111111111","platform":"linux-x64"},
    "fixtureId":"signed-difference",
    "input":"candidate=2; baseline=5",
    "observed":"-3",
    "locator":"toy-fixture.log#L3"
  }
}
```

| Note locator | Authority | Fit | Decision | Compatibility |
|---|---|---|---|---|
| `official-notes.log#L7` | Official | Version and revision mismatch | Reject | Unverified |
| `community-notes.log#L12` | Community | Exact | Retain | Verified for this fixture: expected and observed `-3` at `toy-fixture.log#L3` |

Omit `receipt` or change its observed output to `3`: the community note remains relevant and retained, but compatibility is unverified and there is no passing proof.
