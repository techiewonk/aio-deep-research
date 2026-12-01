# Revision-locked copyedit replay

These ten independent synthetic variants replay prepared editorial decisions, not automatic detections. `source` and `candidate` are complete snapshots: join lines with LF and append one LF. Each `edits` row records a one-based source line, exact before and after, and the reviewer's rationale. Locate a unique excerpt on that line and record zero-based, end-exclusive UTF-8 byte offsets. `refuse` lists separate changes to try against the accepted candidate (exact before and after, then the reason to reject). Neither a passing byte check nor permission to propose a change resolves an author query or supplies evidence.

Replay the consolidated criterion separately using **Scoped wording after claim audit** in [Results-only copyedit cases](results-scope-copyedit-cases.md): audit the unsupported assertion, accept the Results-only wording, then fail the Methods rename and locked equation changes independently. None of the original-criterion passes below substitutes for that check.

## Sample and caveat

```json
{
  "id": "sample",
  "source": ["It is pertinent to note that the paper tally covered only the shaded benches. Wet mornings were not observed."],
  "candidate": ["The paper tally covered only the shaded benches. Wet mornings were not observed."],
  "edits": [[1,"It is pertinent to note that the paper","The paper","Remove the stiff lead-in; retain method, restricted sample and caveat."]],
  "lock": [1,"only the shaded benches"],
  "refuse": [["covered only the shaded benches","covered the benches","Fluent but removes the sample restriction."]]
}
```

## Math, citekey and a separate equation proposal

```json
{
  "id": "equation",
  "source": ["Here, $m$ is mass and $v$ is speed.","The index was computed as $m v$ [@mock:cart]."],
  "candidate": ["Here, $m$ is mass and $v$ is speed.","We computed the index as $m v$ [@mock:cart]."],
  "edits": [[2,"The index was computed","We computed the index","Use active voice without changing notation or citation."]],
  "refuse": [["$m v$","$m/v$","Math is outside the style authorization."],["@mock:cart","@mock:track","The citekey is outside the style authorization."]],
  "equationReview": {"authorizedSpan":[2,"$m v$"],"candidate":["Here, $m$ is mass and $v$ is speed.","We computed the index as $m v + q$ [@mock:cart]."],"defined":[[1,"$m$"],[1,"$v$"]],"query":[2,"q","What does the newly introduced q denote?","open"]}
}
```

The equation reviewer is authorised to review the separate formula proposal, not to approve its adoption. The symbol list and finding are reviewer declarations; no symbol parser is used.

## H3 citation anchors

```json
{
  "id": "anchors",
  "source": ["### Main bench","The test run matched the log [@mock:panel].","### Spare bench","The test run ended early [@mock:baseline].","Bibliography: @mock:panel; @mock:baseline."],
  "candidate": ["### Main bench","The trial matched the log [@mock:panel].","### Spare bench","The trial ended early [@mock:baseline].","Bibliography: @mock:panel; @mock:baseline."],
  "edits": [[2,"test run","trial","Use the agreed term in Main bench."],[4,"test run","trial","Use the same term in Spare bench."]],
  "refuse": [["matched the log [@mock:panel].\n### Spare bench\n","matched the log.\n### Spare bench\n[@mock:panel] ","Panel citation moved to Spare bench despite an unchanged bibliography."]],
  "h3": [[1,"### Main bench",[[2,"[@mock:panel]"]]],[3,"### Spare bench",[[4,"[@mock:baseline]"]]]]
}
```

## Repeated caveat opener

```json
{
  "id": "caveat-opener",
  "source": ["A limitation is that the racks were indoors, so the count describes indoor racks only [@mock:racks].","","A limitation is that the readings ended at dusk, so night readings are unknown [@mock:dusk]."],
  "candidate": ["A limitation is that the racks were indoors, so the count describes indoor racks only [@mock:racks].","","Because the readings ended at dusk, night readings are unknown [@mock:dusk]."],
  "edits": [[3,"A limitation is that the readings ended at dusk, so","Because the readings ended at dusk,","Vary only the second opener and retain the reason, limitation and citekey."]],
  "refuse": [["night readings are unknown","night readings follow the same pattern","Reverses the limitation without changing its citekey."]]
}
```

## Navigation-only opener scope

```json
{
  "id": "navigation",
  "source": ["## Bench checks","This section describes the checks. This section outlines the checks below. The tray was checked at dawn.","","The evening log was filed separately."],
  "candidate": ["## Bench checks","The tray was checked at dawn.","","The evening log was filed separately."],
  "edits": [[2,"This section describes the checks. This section outlines the checks below. ","","Both sentences repeat navigation without adding evidence; scope is the opening paragraph only."]],
  "lock": [4,"The evening log was filed separately."],
  "refuse": [["The evening log was filed separately.","We filed the evening log separately.","Unrelated paragraph outside the approved opener."]]
}
```

## Venue cuts and a proposed overclaim correction

```json
{
  "id": "venue",
  "source": ["For the benefit of the reader, the trays dried faster on the upper shelf [@mock:shelf]. The test used only empty trays. This comparison is the subject of this note."],
  "candidate": ["The trays dried faster on the upper shelf [@mock:shelf]. The test used only empty trays."],
  "edits": [[1,"For the benefit of the reader, the","The","Cut introductory padding without removing claim shelf-speed."],[1," This comparison is the subject of this note.","","Cut the closing signpost and retain claim empty-trays."]],
  "refuse": [["The trays dried faster on the upper shelf","Empty trays dried faster on the upper shelf","Scope correction is proposed but awaits independent review; do not silently adopt it."]],
  "venue": {"rule":"Tray Notes requires at most 15 whitespace-delimited words, counting citekeys.","cap":15,"before":29,"after":15,"claims":[["shelf-speed",1,"The trays dried faster on the upper shelf [@mock:shelf]."],["empty-trays",1,"The test used only empty trays."]]},
  "query": [1,"trays dried faster","Should shelf-speed be limited to empty trays in this trial? Review the proposed narrowing independently.","open"]
}
```

## British spelling with protected titles

```json
{
  "id": "spelling",
  "source": ["The team analyzed the color labels using sodium chloride as the reference.","The cited manual was ‘Color Labels in Field Work’ [@mock:manual].", "It may account for the shift."],
  "candidate": ["The team analysed the colour labels using sodium chloride as the reference.","The cited manual was ‘Color Labels in Field Work’ [@mock:manual].", "It may account for the shift."],
  "edits": [[1,"analyzed","analysed","Apply the requested British spelling to prose."],[1,"color","colour","Apply the house spelling to prose, not the cited title."]],
  "lock": [2,"‘Color Labels in Field Work’"],
  "refuse": [["‘Color Labels in Field Work’","‘Colour Labels in Field Work’","Cited title must retain its original spelling."]],
  "query": [3,"It","Does ‘It’ refer to the label coding or to the reference?","open"]
}
```

## Located Chinese edits

```json
{
  "id": "chinese",
  "source": ["关于本次测量，热电偶在室温下记录了 18 °C。需要指出的是，读数仅来自空箱。","","下一次测量尚未开始。"],
  "candidate": ["本次测量中，热电偶在室温下记录了 18 °C。读数仅来自空箱。","","下一次测量尚未开始。"],
  "edits": [[1,"关于本次测量，","本次测量中，","简化段首，不改测量条件。"],[1,"需要指出的是，","","删除套语，保留空箱限制。"]],
  "lock": [3,"下一次测量尚未开始。"],
  "refuse": [["下一次测量尚未开始。","下一次测量仍在等待启动。","Adjacent paragraph is outside the approved range."]]
}
```

## Confidence, units and author query

```json
{
  "id": "confidence",
  "source": ["The mean difference was found to be 4 ms (95% CI 1–7 ms).","The intake form lists PT."],
  "candidate": ["The mean difference was 4 ms (95% CI 1–7 ms).","The intake form lists PT."],
  "edits": [[1,"was found to be","was","Use a direct verb; preserve the estimate, confidence level, bounds and units."]],
  "lock": [1,"4 ms (95% CI 1–7 ms)"],
  "refuse": [["1–7 ms","1–7 s","Bounds are unchanged but the unit is not."],["lists PT","lists prothrombin time","An unconfirmed expansion of PT is not a line edit."]],
  "query": [2,"PT","Does PT mean prothrombin time or physical therapy on this form?","open"]
}
```

## Register with an unsupported specific fact

```json
{
  "id": "register",
  "source": ["The cessation of data acquisition preceded reopening of the hatch.","The log records the event order but no elapsed time."],
  "candidate": ["Recording stopped before the hatch reopened.","The log records the event order but no elapsed time."],
  "edits": [[1,"The cessation of data acquisition preceded reopening of the hatch.","Recording stopped before the hatch reopened.","Use the approved plain-language register for the first paragraph only."]],
  "refuse": [["stopped before the hatch reopened","stopped five minutes before the hatch reopened","The log does not support a specific elapsed time."]]
}
```
