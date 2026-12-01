# Seven-minute Beamer defense example

This is a self-contained synthetic thesis excerpt and editable talk plan, not a real study or a finished defense. The example asks whether shelving order changes retrieval time in a simulated archive. It does not establish an effect in a real archive.

## Frozen thesis excerpt

The first JSON block is the thesis excerpt for this exercise. Its SHA-256 covers the UTF-8 text inside the fence, without the delimiting newlines and with CRLF normalized to LF. An anchor identifies a section, table and row; the locator is not a topic name or a link to the whole thesis.

```json
{
  "revision": "archive-simulation-v1",
  "rows": [
    {"anchor":"Section 3.1 / Table 1 / row A","finding":"Across 40 simulated requests, median retrieval was 31 s in shelf order and 38 s in arrival order."},
    {"anchor":"Section 3.2 / Table 2 / row B","finding":"In the 12-request dense-shelf subset, both orders had a median retrieval time of 44 s."},
    {"anchor":"Section 2.2 / Table 3 / row C","finding":"The simulation used one fixed shelf layout and did not model staffing or queues."}
  ]
}
```

## Editable frame plan

Edit speaker cues and the time allocation below, keeping the main route at 420 seconds. A result must select its exact frozen thesis row; the displayed result is taken from that row, not retyped into the plan. `seconds: null` means Q&A only, not a zero-second main frame. The scheduled talk ends on `M5`. Open a `B` frame only in response to a question. The example uses editable text only: an external asset reference, even one that looks local, blocks source generation rather than being ignored.

```json
{
  "thesisSha256": "ae03f66511018861268fef045b799ad75a2ecb33d4ade7ce53548eab3adac42e",
  "frames": [
    {"id":"M1","track":"main","kind":"orientation","seconds":45,"title":"Question and scope","body":"Does shelf order change retrieval time in a simulated archive?","cue":"Define the task and state that this is a simulation."},
    {"id":"M2","track":"main","kind":"orientation","seconds":80,"title":"Comparison design","body":"Compare shelf order with arrival order using the same request sequence.","cue":"Explain the comparison and distinguish the full run from its subset."},
    {"id":"M3","track":"main","kind":"result","seconds":95,"title":"Full-run median","anchor":"Section 3.1 / Table 1 / row A","cue":"Read the two medians and name the population before interpreting the contrast."},
    {"id":"M4","track":"main","kind":"result","seconds":100,"title":"Dense-shelf subset","anchor":"Section 3.2 / Table 2 / row B","cue":"Explain that equal medians do not establish equivalence."},
    {"id":"M5","track":"main","kind":"orientation","seconds":100,"title":"Conclusion and next check","body":"Test the approach under varied layouts before considering a real deployment.","cue":"Recap the scope, propose the follow-up and stop at this frame."},
    {"id":"B1","track":"backup","kind":"result","seconds":null,"title":"What did the simulator omit?","anchor":"Section 2.2 / Table 3 / row C","cue":"Use for questions about transfer to a staffed archive."},
    {"id":"B2","track":"backup","kind":"result","seconds":null,"title":"Which requests were in the subset?","anchor":"Section 3.2 / Table 2 / row B","cue":"Use for questions about the subset denominator and its medians."}
  ]
}
```

Main checkpoints: `00:45`, `02:05`, `03:40`, `05:20`, `07:00`. Both backup frames are beyond the main route and excluded from frame numbering. These are allocated times, not measured rehearsal times.

## Local proof

From the repository root, run `node --test test/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.test.mjs`. The checker at `skills/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.mjs` emits the editable `.tex` to stdout; it does not compile or save a preview. Run it with Node and redirect stdout to a UTF-8 file in an authorized local workspace (on Windows use a shell with UTF-8 redirection).

The focused test can build a transient PDF preview of this exact fixture. Opt in using both `TIMED_BEAMER_PDFLATEX` (preinstalled MiKTeX `pdflatex`) and `TIMED_BEAMER_PDFTOTEXT` (preinstalled Poppler `pdftotext`), with absolute paths to local executables. With neither selected the test reports the preview as skipped, not verified. The test disables package installation and shell escape, uses a new worktree-local build directory and removes its output. It checks PDF page order, result locators, timing and appendix labels in extracted text, not visual fidelity. No source or preview is uploaded. Read the rendered deck at presentation size and rehearse against the clock before using the plan for a defense.
