# Local recovery and waiver evidence

This is a synthetic release-readiness exercise. The artifacts are inert UTF-8 strings (no trailing newline in either decoded string), not packages or configuration. The built-in checker reads only this bundled asset. It checks the exact LF-terminated JSON block bytes and the exact decoded artifact bytes; it neither consumes real release inputs nor performs an operation.

```json
{
  "kind": "synthetic-recovery-waiver-candidate",
  "candidate": { "version": "toy-v2", "artifact": "toy exhibit: three trays", "sha256": "6a5a05a86be2d0a1391c245a12aee38abd468b185123661feaadbd805938e6da" },
  "prior": { "version": "toy-v1", "artifact": "toy exhibit: two trays", "sha256": "d8b7df1db062c714b52ec4348ec90930700e08072f306fbf979709a83df820fd" },
  "recoveryStep": { "id": "confirm-toy-tray-labels", "owner": null },
  "waiver": { "id": "toy-waiver-1", "stepId": "confirm-toy-tray-labels", "status": "proposed", "approver": null },
  "migration": { "id": "toy-tray-merge", "reversible": false, "applied": false },
  "correctiveVersion": { "version": "toy-v3", "status": "proposed" },
  "retrospective": { "status": "not-run" }
}
```

The expected readiness verdict is `held`: `confirm-toy-tray-labels` has no owner, and the proposed waiver has no approver and does not clear the step. The retrospective remains `not-run`. `toy-v1` is a selectable prior artifact only on the pre-migration path; selection is not restoration. The irreversible migration is blocked and unapplied. If the prior version cannot safely be selected after an irreversible change, `toy-v3` records the proposed corrective-version fallback, not a built or published version.

From this skill's directory, run `node scripts/check-local-recovery-waiver-evidence.mjs`. Exit 0 means the checker reproduced the held toy record, not release readiness. Exit 2 means the bundled evidence could not be verified. No real configuration change, rollback, migration, corrective release, or authorization is implied.
