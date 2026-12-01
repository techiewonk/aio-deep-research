# Panel and prospective sampling fixture

See the [canonical panel and prospective sampling replay](integration-design-and-joint-display-replays.md#panel-review-and-prospective-sampling) for the method, limits, and test command. The checker test reads the annotated block at this path.

```mixed-methods-integration-v1
{
  "panel": {
    "question": "Q1",
    "treated": {"adoption": 2, "scores": [6, 12, 20]},
    "comparison": {"adoption": null, "scores": [20, 22, 24]},
    "interview": {"question": "Q1", "direction": "down", "finding": "The interview record describes perceived worsening after the schedule changed."},
    "seededClaim": "The schedule caused the score increase."
  },
  "plan": {
    "design": "explanatory-sequential",
    "priority": "quantitative",
    "questions": [
      {"id": "Q1", "source": "pilot scorecards", "instrument": "paired scorecard", "measure": "score change in points", "analysis": "paired contrast and discrepancy screen"},
      {"id": "Q2", "source": "fictional interview notes", "instrument": "structured prompts", "measure": "coded change in perceived ease", "analysis": "direction coding and comparison with Q1 where linked"}
    ],
    "pilot": {
      "question": "Q1", "referenceChange": 6, "readyAt": 3,
      "results": [{"id": "station-a", "change": 6}, {"id": "station-b", "change": -1}, {"id": "station-c", "change": 1}]
    },
    "sampling": {"kind": "pilot-discrepancy", "ruleId": "gap-v1", "boundAt": 1, "minGap": 5, "selectedAt": 4, "selected": ["station-b", "station-c"]},
    "interviews": {"startAt": 5, "readyAt": 7, "finding": {"question": "Q2", "direction": "down", "finding": "The selected interview records describe less ease after the schedule changed."}},
    "integration": {"kind": "compare-strands", "at": 8, "quantitativeQuestion": "Q1", "qualitativeQuestion": "Q2"},
    "fallback": {"kind": "contextual-only", "at": 10}
  },
  "variants": {
    "earlyInterviews": {"startAt": 2, "readyAt": 6, "finding": {"question": "Q2", "direction": "down", "finding": "The early interview record describes less ease; it is not from a pilot-selected sample."}},
    "missingMeasureQuestion": "Q2",
    "concurrentSampling": {"kind": "independent-frame", "frame": ["station-a", "station-c"], "selectedAt": 1, "selected": ["station-a"]}
  }
}
```
