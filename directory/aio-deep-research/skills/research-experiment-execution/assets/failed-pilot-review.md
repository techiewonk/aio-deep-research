# Synthetic failed-pilot review

**Expected:** The analysis reads the fixture named in its frozen input manifest. **Observed:** The run used a different local fixture, and its table had already been sent for internal review. The input-digest mismatch is execution evidence, not a null scientific result.

| Item | Review note |
|---|---|
| Containment | Keep the failed receipt; mark the table and any draft claim using it as unverified. |
| Contributing factor | The recorded invocation used a relative path whose resolution changed with the working directory. Retain the command and directory evidence. |
| Unverified explanation | An old cache could also have contributed. Keep it as a hypothesis unless the log supports it. |
| Preventive action | The run owner will require an exact input manifest before executing the next pilot. Record the owner and target date in the action ledger. |
| Effectiveness check | Run from a different directory with the wrong fixture and confirm it is rejected, then run from the intended fixture and compare the resulting digests. Record who verified the new revision. |

The preventive action is still open until the retest is recorded. This is a desk-check example, not a record of an incident or an executed safeguard.
