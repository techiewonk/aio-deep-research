# School assignment, scoring and assent

Use this dry run to check three separate decisions: what was assigned, what the scoring check can show, and whether planned collection must be held. Every school, classroom, participant slot, and score below is invented. No recruitment, administration, or collection took place. The item scores were authored offline and are not study outcomes or records of assent.

## Assignment and observation

The fictional study asks whether a classroom activity changes the end-of-unit three-item score relative to usual instruction. The proposed allocation draws two of four schools uniformly for the activity; the other two continue usual instruction. The fixture shows one possible draw, not an executed randomization. Both classrooms inherit their school's arm. Student item responses are observations nested in classrooms nested in schools; neither the eight classrooms' student slots nor the 24 item cells are independent assignments.

## Scoring and the collection hold

`synthetic-three-item-r1` scores three items in common direction as 0 or 1 and sums them to 0–3. On the eight authored rows, Cronbach's alpha is 0.35. This is an internal-consistency calculation on this exact toy matrix, not evidence of validity, test–retest reliability, reliability in the intended population, or adequate precision. The small, nested mock sample cannot substantiate a general reliability claim. Alpha is neither a measure of school clustering nor an input to the assent decision.

The fixture assumes guardian permission is otherwise in place and requires affirmative assent for every planned student slot. The assent register has no entry for `toy-04-B`. Hold all planned collection in this exercise; do not replace the slot, recode it as a refusal, or use the authored scores as collected data. A designated reviewer would need to resolve the missing record against the approved process and review permission separately. The checker cannot authorize collection, even if a counterfactual register has no missing entries.

```clustered-assignment-and-assent-v1
{
  "designRevision": "synthetic-school-allocation-r1",
  "instrumentRevision": "synthetic-three-item-r1",
  "assentRevision": "synthetic-assent-register-r1",
  "schools": [
    { "id": "toy-01", "arm": "activity", "classrooms": { "A": [0, 0, 0], "B": [0, 0, 1] } },
    { "id": "toy-02", "arm": "usual",    "classrooms": { "A": [0, 1, 0], "B": [0, 1, 1] } },
    { "id": "toy-03", "arm": "activity", "classrooms": { "A": [1, 0, 1], "B": [1, 1, 0] } },
    { "id": "toy-04", "arm": "usual",    "classrooms": { "A": [1, 1, 1], "B": [1, 1, 1] } }
  ],
  "assent": {
    "toy-01-A": "recorded", "toy-01-B": "recorded",
    "toy-02-A": "recorded", "toy-02-B": "recorded",
    "toy-03-A": "recorded", "toy-03-B": "recorded",
    "toy-04-A": "recorded"
  }
}
```

## Planning-only analysis handoff

If separately authorized data were later available, average each student's total within their assigned school, then take the difference between the two equal-weight arm averages of school means (activity minus usual instruction). The target is a school-average assignment contrast for these eligible schools, not a student-weighted contrast. Check missing outcomes by school and arm and check for spillover between schools before interpreting it. If the intended balanced randomization was executed and documented, an exact test of the sharp no-effect null would permute school labels over the six possible allocations, not shuffle student rows. With four schools the resulting inference would be coarse and would not support strong or broad claims. No contrast, test, or effect estimate is released from this dry run.

## Check the fixture

From this skill directory, pass the independently recorded lowercase SHA-256 of the reviewed Markdown as the sole argument, and send the exact bytes on standard input:

```sh
node scripts/check-clustered-assignment-and-assent.mjs "$expected" < assets/clustered-assignment-and-assent.md
```

In PowerShell, use `cmd /c "node scripts\check-clustered-assignment-and-assent.mjs $expected < assets\clustered-assignment-and-assent.md"` for byte-preserving input. Do not rehash an unreviewed candidate to obtain its expected digest. A valid receipt reports the school assignment, toy scoring evidence, collection decision and scope of the handoff. Exit `0` means the fixture passed the structural check, not that collection is authorized. Unpinned, oversized, or invalid input exits `1` without a receipt. This checker only accepts the bounded synthetic format above; do not send real participant data.
