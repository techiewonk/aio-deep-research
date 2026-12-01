# Check protocol gaps against exact revisions

Keep the requirement ledger separate from the protocol and from the closure receipts.

## Exact revision closure receipts

Keep a separate list of requirements: requirement ID, stable gap ID, closure-check ID, and explicit key/value assertions. Compare it with the exact protocol JSON text using `crosswalk`. Record matching fields and classify all, some or no matches as evidenced, partial or absent. Preserve the prior rows across a revision. A former gap stays open even if all required fields now exist, unless a passing replay is bound to the exact revision digest and the same gap and check IDs. Run the checks before supplying receipts; the crosswalk matches receipt fields but does not authenticate or execute a receipt.
