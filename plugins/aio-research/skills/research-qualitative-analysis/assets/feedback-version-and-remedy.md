# Version-specific feedback and remedy

A fictional export tool can show the same user-visible symptom, “nothing downloaded,” for different reasons. Triage the symptom by observed version and cause hypothesis, not by wording alone. In this exercise, the v1 reports suggest a buried download control; the v2 trace suggests a writer timeout. Neither hypothesis is established as fact.

Run the bundled replay from the repository root with Node.js 22 or later:

```sh
node skills/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.mjs
```

The checker reads only the pinned synthetic fixture below. It excludes the denied row before coding or counting. Reports from the same confirmed reporter via two routes count twice as records but once as independent support; an unlinked report counts as a mention and not as confirmed support. A contrary report remains visible alongside the supporting reports, and one record can carry multiple codes. The sample has no population denominator.

The worklist escalates a single severe keyboard blocker for accessibility review without calling it recurring. Two independent supporters qualify the v1 download issue for a separate, owned proposal. That proposal moves only the download control and specifies a version-specific retest over comparable eligible attempts. There is no observed retest; both actions remain pending. The replay checks the handoff, not the proposed remedies.

```feedback-version-and-remedy-v1
{
  "revision": "synthetic-export-feedback/1",
  "records": [
    {"id":"r01","route":"support","allowed":true,"reporter":"u01","version":"v1","codes":[["download-missing","buried-control","support","minor","Export completed, but I missed the download control."]]},
    {"id":"r02","route":"survey","allowed":true,"reporter":"u01","version":"v1","codes":[["download-missing","buried-control","support","minor","I reported the same missed control in the survey."]]},
    {"id":"r03","route":"pilot","allowed":true,"reporter":"u02","version":"v1","codes":[["download-missing","buried-control","support","minor","The completed export control was below the fold."],["help-label","ambiguous-copy","support","minor","I could not tell what the help label meant."]]},
    {"id":"r04","route":"support","allowed":true,"reporter":null,"version":"v1","codes":[["download-missing","buried-control","support","minor","I found the download control only after scrolling."]]},
    {"id":"r05","route":"pilot","allowed":true,"reporter":"u03","version":"v1","codes":[["download-missing","buried-control","contrary","minor","I saw the download control immediately and saved the file."]]},
    {"id":"r06","route":"pilot","allowed":true,"reporter":"u04","version":"v2","codes":[["download-missing","writer-timeout","support","minor","The control was visible, but the toy event log shows a write timeout."]]},
    {"id":"r07","route":"pilot","allowed":true,"reporter":"u05","version":"v2","codes":[["keyboard-blocker","focus-trap","support","severe","Tab navigation could not leave the export options."]]},
    {"id":"r08","route":"support","allowed":false,"reporter":"u06","version":"v2","codes":[["download-missing","writer-timeout","support","minor","Denied synthetic marker."]]}
  ],
  "worklist": [
    {"key":["v2","keyboard-blocker","focus-trap"],"route":"severity-escalation","owner":"accessibility-review","proposal":"Remove the focus trap in export options.","retest":{"version":"v2","task":"Exit export options using only the keyboard","numerator":"attempts blocked by focus","denominator":"eligible keyboard-only export options attempts","expected":"no focus blockers in comparable eligible attempts","observed":null}},
    {"key":["v1","download-missing","buried-control"],"route":"recurring-remedy","owner":"export-maintenance","proposal":"Move only the v1 download control above the fold.","retest":{"version":"v1","task":"Find and save a completed export without help","numerator":"attempts missing the download control","denominator":"eligible first attempts after a completed v1 export","expected":"fewer misses per eligible attempt with the moved control than with the original v1 layout","observed":null}}
  ]
}
```
