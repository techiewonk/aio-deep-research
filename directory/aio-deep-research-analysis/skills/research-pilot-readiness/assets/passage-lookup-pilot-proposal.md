# Passage lookup pilot proposal

Use this proposal to test one narrow lookup goal on fictional material. The seeded struggle is a hypothesis about the user problem, not an observed interview.

## Unaided exact passage

Prototype one local interaction: find the exact passage supporting a claim and return its document revision and paragraph. Use plain text and a local fixture rather than integrating with a citation manager. The seeded trace represents a person returning the right document but the wrong paragraph. After appropriate approval, ask researchers to walk through a recent lookup and where it broke down; use those interviews to confirm or revise the goal and threshold before handoff. No interviews have been conducted for this exercise. Automated citation generation and unattended merges are out of scope before prototype review. A correct fixture lookup is not prototype approval.

```json
{"id":"toy:lookup@1","interviewStatus":"unobserved","struggle":{"locator":"toy:lookup@1#/struggle","note":"Mock lookup returned the correct document but the wrong paragraph."},"expected":{"document":"toy:field-notes@1","paragraph":3,"passage":"The markers were counted after the gate closed."},"maxSeconds":60,"nonGoals":["automated citation generation","unattended merges"]}
```

Run the exact lookup within 60 seconds without hints: score the document revision, paragraph and verbatim passage together. A right document with the wrong passage is a failure, even under the time limit. Record observed time and hints separately if this task is later run; this replay only checks seeded values.
