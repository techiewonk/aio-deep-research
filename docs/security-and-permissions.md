# Security and permissions

The default installation copies selected skills only. It does not enable hooks, grant tool permissions, register external services, or transfer project data. Keep private artifacts and receipts in the authorized workspace.

- `aio-deep-research audit --project DIRECTORY` inventories known configuration paths without reading their contents. It reports redirected paths and files requiring manual review; it is not a security scan of the contents.
- [Check a task receipt](task-and-artifact-standard.md) before relying on an output. A byte match does not establish correctness, sign-off or permission.
- `node guardrails/check-policy.mjs ACTION TASK-RECORD DECISION-RECORD` checks a recorded decision against the exact task bytes, revision, action and a canonical UTC expiry such as `2030-01-01T00:00:00.000Z`. The [decision schema](../schemas/decision.schema.json) defines the record. An expired, declined or mismatched record blocks this check. `record-matches` is **not** authentication or permission to perform an action; the operator must separately verify actual authority. This helper performs no external action.
- Public file retrieval requires explicit network opt-in, a supported fixed source and a previously recorded digest. Choose a destination in the approved workspace; the adapter does not determine ownership or policy for its parent directory.
- The optional [startup hook](host-compatibility.md) supplies static guidance. It does not interpret approvals or enforce permissions.

Repository publication, manuscript submission, research deposit and live data collection require their own approvals. A task plan, source file, hook result, model response or completed local test cannot confer that authority.
