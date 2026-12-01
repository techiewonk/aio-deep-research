# research-adversarial-review references

Worked examples and method guides for the research-adversarial-review skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="adversarial-review-example"></a>

## Worked example: adversarial review of a synthetic manuscript

All names, numbers, and findings here are fictional. The example shows the shape of a complete review record, not a judgment about any real study.

### Artifact

`reminder-study.md`, revision `r3`. Claimed contribution: "Daily text reminders increase weekly exercise sessions among adults aged 30 to 60."

### Pre-commitment (written before reading the body)

- To stand, the paper must show a between-group difference in weekly sessions measured the same way in both groups, over a period long enough to separate novelty from habit.
- Fatal if absent: a comparison group that received no reminders, or attrition reported by group.
- Severity norm: a behavioral-health journal that treats unreported differential attrition as critical.

### Challenge outcomes

| Challenge | Outcome |
|---|---|
| Core thesis | Finding A1 |
| Evidence selection | Finding A2 |
| Confirmation bias | Run, nothing found: the authors report two outcomes that did not improve. |
| Logic chain | Finding A3 |
| Overgeneralization | Finding A4 |
| Alternative explanations | Finding A3 (same root) |
| Blind spots | Run, nothing found beyond A4. |
| "So what?" | Run, nothing found: the effect size and cost comparison in the discussion answer it. |

### Findings

| ID | Severity | Locator | Finding | What would resolve it |
|---|---|---|---|---|
| A1 | major | Abstract, sentence 2 | "Increase weekly exercise" is measured only in weeks 1–4; the 12-week follow-up in the method is not reported. | Report weeks 5–12 or narrow the claim to the first month. |
| A2 | critical | Method §2.3; Table 2 | 41 of 120 control participants and 12 of 118 reminder participants left the study; the analysis uses completers only. | An intention-to-treat analysis or a sensitivity analysis for missing outcomes. |
| A3 | major | Results §3.1 → Discussion ¶2 | Self-reported sessions could rise because reminders prompt reporting, not exercise. The device-recorded subset in Table 3 is not compared between groups. | Compare device-recorded sessions between groups. |
| A4 | minor | Title; Discussion ¶4 | The sample is office workers from one employer; the title implies adults generally. | Name the setting in the title or the scope sentence. |

### Strongest counter-argument

The reported effect may come from who stayed in the study and how exercise was counted, not from the reminders. The control group lost a third of its participants while the reminder group lost a tenth, and only completers were analyzed. Self-reports were the outcome, and reminders plausibly increase reporting itself. Until an intention-to-treat estimate and a device-recorded comparison agree with the headline result, the evidence fits "reminders change who reports exercise" as well as "reminders change exercise."

### Self-check

- A2 restates no limitation the authors already gave: the paper mentions attrition but not that it differs by group.
- No finding is about wording alone except A4, which is graded minor.
- Both pre-committed fatal conditions were tested: a no-reminder group exists; attrition by group was found in Table 2.
