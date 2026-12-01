# Clustered survey spillover proof

**Fictional, offline example.** Six invented villages were assigned as whole clusters, three to an invitation and three to comparison. The observed survey contrast is **+50 percentage points** at equal village weight. This is descriptive: a synthetic exposure record crosses arms, and outcomes are missing at different rates. Do not report a household-level effect, p-value, or confidence interval.

## Dataset and units

`village-followup-demo-v1` contains the entire fictional baseline roster and its follow-up. `survey.revision` pins the questionnaire, `survey.window` pins the observation window relative to assignment, and `survey.item` is the sole outcome. `1` and `0` are completed yes/no responses; `null` means the rostered household has no valid follow-up response, not a no. There are no replacements. Assignment and comparison units are villages; households are measurement units, not independent assignments. The hypothetical roster-level effect of an invitation versus comparison absent cross-village exposure is not identified by this exercise.

| Assigned arm | Villages | Rostered | Observed | Missing | Attrition | Mean of observed village proportions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Invitation | 3 | 9 | 7 | 2 | 2/9 | 13/18 |
| Comparison | 3 | 9 | 6 | 3 | 3/9 | 2/9 |

First calculate the yes proportion among observed households within each village, then average those proportions within the originally assigned arm. The invitation mean is `(2/3 + 1 + 1/2)/3`; the comparison mean is `(2/3 + 0 + 0)/3`. Subtract comparison from invitation. This weights each village equally regardless of response count, and does not fill missing outcomes or measure a full-roster effect.

The contact log records an invitation from V02 reaching H13 in comparison village V05 during follow-up. Keep V05 in its assigned arm; the log is an interference diagnostic, not a reassignment or estimate of spillover size. The log does not establish that unlisted households had no exposure. Before reconsidering a causal claim, specify a design and exposure mapping that can identify the intended contrast, address missing outcomes, and plan inference at the assignment level. No real households or villages were surveyed.

## Reproduce offline

From the skill directory, run `node scripts/check-clustered-survey-spillover-proof.mjs <reviewed-sha256>`. Use the lowercase SHA-256 of the reviewed bytes of this asset, not a fresh digest of unreviewed input. The checker reads its sibling asset relative to the script, requires one bounded UTF-8 fixture block, derives attrition and the descriptive contrast from the roster, and reports explicit inferential limits. A successful receipt verifies the fixture, not a causal claim.

```clustered-survey-spillover-v1
{
  "datasetRevision": "village-followup-demo-v1",
  "survey": {
    "revision": "household-invitation-survey-v1",
    "window": "days 28-35 after assignment",
    "item": "Did your household use the fictional reading kit in the last seven days?"
  },
  "assignment": [
    ["V01", "invitation"], ["V02", "invitation"], ["V03", "invitation"],
    ["V04", "comparison"], ["V05", "comparison"], ["V06", "comparison"]
  ],
  "roster": [
    ["H01", "V01", 1], ["H02", "V01", 1], ["H03", "V01", 0],
    ["H04", "V02", 1], ["H05", "V02", 1], ["H06", "V02", null],
    ["H07", "V03", 0], ["H08", "V03", 1], ["H09", "V03", null],
    ["H10", "V04", 1], ["H11", "V04", 1], ["H12", "V04", 0],
    ["H13", "V05", 0], ["H14", "V05", 0], ["H15", "V05", null],
    ["H16", "V06", 0], ["H17", "V06", null], ["H18", "V06", null]
  ],
  "invitationContacts": [["V02", "H13"]]
}
```

Each roster row is `[household ID, assigned village ID, follow-up response]`. Each log row is `[inviting village ID, recipient household ID]` for the stated follow-up window. Recipient village and arm are derived from the roster and assignments, not supplied by the log.
