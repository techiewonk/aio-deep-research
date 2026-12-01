# Results-only copyedit cases

These synthetic cases demonstrate an audit followed by a bounded Results copyedit. Treat each case as independent. All judgments are prepared for the example; the byte checks do not discover claims, infer meaning, authorize edits, or verify reviewer identity. `source` and `candidate` are complete snapshots: join lines with LF and append one LF. Edit rows contain ID, one-based source line, exact before and proposed after, decision, and rationale. Only approved rows are applied. The before/after columns also serve as the change log.

## Scoped wording after claim audit

Locate and report the unsupported assertion in the original before considering prose edits. Keep its issue open in the accepted wording candidate. The Results scope runs from after the Results heading to before Discussion. The equation is locked even within that scope.

```json
{
  "source": ["# Counter pilot","## Methods","Label: paired counter","## Results","The log recorded a total of 8 ticks in all.","Every counter improved.","Locked equation: $d=b-a$","## Discussion","The fixture ends here."],
  "candidate": ["# Counter pilot","## Methods","Label: paired counter","## Results","The log recorded 8 ticks.","Every counter improved.","Locked equation: $d=b-a$","## Discussion","The fixture ends here."],
  "edits": [["methods-label",3,"Label: paired counter","Label: independent counter","declined","Outside the Results scope."],["trim-wording",5,"The log recorded a total of 8 ticks in all.","The log recorded 8 ticks.","approved","Wording only; the total is unchanged."],["locked-equation",7,"$d=b-a$","$d=a-b$","declined","The equation is locked."]],
  "meaning": ["trim-wording","fixture-editor","wording-only"],
  "claim": ["all-counters",6,"Every counter improved.","measured","review-needed"],
  "lock": [7,"$d=b-a$"]
}
```

## Repetitive hedge

Remove only the redundant hedge, not the remaining uncertainty. Decline a rewrite that makes the interpretation certain and a cleanup outside Results.

```json
{
  "source": ["## Methods","The timer log was kept.","## Results","The delay may possibly reflect queueing."],
  "candidate": ["## Methods","The timer log was kept.","## Results","The delay may reflect queueing."],
  "edits": [["outside-scope",2,"The timer log was kept.","We kept the timer log.","declined","Outside the Results scope."],["drop-hedge",4,"may ","","declined","Would make an uncertain interpretation definite."],["remove-repetition",4,"possibly ","","approved","Redundant after may; remove only possibly."]],
  "lock": [4,"may "]
}
```

## Caption versus quoted spelling

The figure-source spelling is the chosen convention for the caption only. The quoted spelling is part of the source material, not a consistency error.

```json
{
  "source": ["## Results","Figure B. Grey markers denote 12 readings.","The notebook reads \"grey markers\"."],
  "candidate": ["## Results","Figure B. Gray markers denote 12 readings.","The notebook reads \"grey markers\"."],
  "edits": [["caption-spelling",2,"Grey","Gray","approved","Match the figure-source label, preserving the count."],["quoted-spelling",3,"grey markers","gray markers","declined","The notebook quote is verbatim."]],
  "figure": ["# Figure B source","legend: Gray markers","readings: 12"],
  "locations": [["source",2,"Grey","mismatch"],["figure",2,"Gray","reference"],["source",3,"\"grey markers\"","intentional-quote"]]
}
```

## Approved blocks and response-only issue

Only the named Sample and Summary blocks are approved. A polished response claiming a change to Follow-up does not close that request when the manuscript is unchanged there.

```json
{
  "source": ["## Results","### Sample","The count was made twice.","### Summary","A total of 6 switches were observed.","### Follow-up","See Appendix."],
  "candidate": ["## Results","### Sample","We counted twice.","### Summary","We observed 6 switches.","### Follow-up","See Appendix."],
  "edits": [["sample",3,"The count was made twice.","We counted twice.","approved","Approved Sample block."],["summary",5,"A total of 6 switches were observed.","We observed 6 switches.","approved","Approved Summary block."],["follow-up",7,"See Appendix.","See Appendix A.","declined","Follow-up is outside the approved blocks."]],
  "blocks": [["Sample",2,3],["Summary",4,5]],
  "response": ["appendix-reference","Name the appendix.","The cross-reference now names Appendix A.","open"]
}
```

## Protected unit, quotation and name

Show the accepted style change alongside independent refusals. The values, unit, quotation and proper name remain as supplied.

```json
{
  "source": ["## Results","The reading was recorded during the test.","The log lists 4 ms.","The status was \"ready now\".","The station was Alder Bay."],
  "candidate": ["## Results","We recorded the reading during the test.","The log lists 4 ms.","The status was \"ready now\".","The station was Alder Bay."],
  "edits": [["active-voice",2,"The reading was recorded during the test.","We recorded the reading during the test.","approved","Use active voice without changing the event."],["unit",3,"ms","s","declined","Changing the unit changes the measurement."],["quotation",4,"\"ready now\"","\"ready\"","declined","Do not shorten verbatim material."],["proper-name",5,"Alder Bay","Alder Cove","declined","Keep the recorded station name."]]
}
```

## Parallel wording and causal strength

The paired snapshots show both local wording changes. Preserve the association wording and defer the undefined term to the author.

```json
{
  "source": ["## Results","At the east desk, we observed a shift.","At the west desk, we observed a shift.","The shift accompanied the schedule change."],
  "candidate": ["## Results","We observed a shift at the east desk.","We observed a shift at the west desk.","The shift accompanied the schedule change."],
  "edits": [["east-word-order",2,"At the east desk, we observed a shift.","We observed a shift at the east desk.","approved","Use direct word order."],["west-word-order",3,"At the west desk, we observed a shift.","We observed a shift at the west desk.","approved","Match the parallel sentence."],["causal-strength",4,"accompanied","resulted from","declined","An association does not justify a causal upgrade."]],
  "query": [4,"shift","Does shift refer to an elapsed-time change or a staffing period?","open"]
}
```

## Citekey, confidence and author query

Pair the original with the revised passage. Do not change the citekey, turn tentative wording into certainty, or silently choose a referent for the ambiguous phrase.

```json
{
  "source": ["## Results","We found that the change may be a reset [@mock:counter].","The other reading was excluded."],
  "candidate": ["## Results","The change may be a reset [@mock:counter].","The other reading was excluded."],
  "edits": [["trim-reporting-frame",2,"We found that the","The","approved","Remove the redundant reporting frame."],["confidence",2,"may be","is","declined","Preserve the confidence qualifier."],["citekey",2,"[@mock:counter]","[@mock:other]","declined","Retain the supplied citekey."],["unconfirmed-referent",3,"other reading","evening reading","declined","The source does not specify which reading."]],
  "query": [3,"other reading","Which reading was excluded?","open"]
}
```

## Adequate paragraph stays untouched

Leave the first paragraph byte-identical. Remove only the empty reporting frame from the second. Compare reference keys and restrictions in both paragraphs after the cut.

```json
{
  "source": ["## Results","The comparison covers only the sampled desks [@mock:desks].","","It is worth mentioning here for the sake of completeness that the log covers only the morning checks [@mock:log]."],
  "candidate": ["## Results","The comparison covers only the sampled desks [@mock:desks].","","The log covers only the morning checks [@mock:log]."],
  "edits": [["cut-empty-frame",4,"It is worth mentioning here for the sake of completeness that the","The","approved","Cut the redundant reporting frame; retain the limit and citekey."]],
  "preserve": [[2,"only the sampled desks [@mock:desks]"],[4,"only the morning checks [@mock:log]"]]
}
```
