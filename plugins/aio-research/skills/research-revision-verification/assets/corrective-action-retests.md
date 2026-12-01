# Retest a corrective action

Use independent records for an immediate correction, scheduled effectiveness observations, and a next-batch reviewer audit. Neither of these fictional checks authenticates observers or grants clearance.

## Prespecified three-trial effectiveness

Keep the source finding, cause evidence, corrective action, and observation plan distinct. For `effectiveness`, freeze the action ID, the three scheduled trial IDs and the expected count before collecting observations. Bind the immediate correction and each scheduled observation to that plan digest and record the exact output digest and actual count. The checker compares the supplied values; it does not authenticate observations or inspect separately stored evidence.

The booklet label sort expects four labels. Its immediate correction passes, then `birch` and `alder` each return four. With `willow` unobserved, effectiveness stays `open`; the immediate pass is not a scheduled rerun. In the consolidated replay, `willow` returns three, leaving effectiveness `unresolved` while the first two results remain clean. Three clean reruns would instead produce `clean-under-plan` for this fixture only.

## Dated next-batch audit

Pass process records with `id`, numeric `impact` and `occurrences`, `owner`, `proposed`, `nextBatch` and `checkOn` to `scheduleAudits`, along with the available reviewer IDs. Sort by impact, then recurrence. Record the rejected self-assignment and the substitute, batch and date; no substitute means the check stays pending. `checkNextBatch` expects an observation bound to that reviewer, batch and date with a nonempty list of actual and expected labels. A mismatch reopens a previously fixed finding. An absent, misbound or self-authored observation does not establish effectiveness. Reviewer IDs in this fixture are declarations, not authenticated identities.
