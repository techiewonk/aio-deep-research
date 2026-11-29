# Held access review: synthetic export freshness

This exercise checks a record, not an access system. Use the two invented exports below. Do not obtain live exports, include real identifiers or records, change access, or treat the result as approval or proof that access changed.

## Declare the review context before checking exports

- Authorized export source: `syn-register`. Declared approver: `syn-steward`. Declared independent reviewer: `syn-auditor`.
- Expected current export: `syn-export-b`. Its capture must be at or after `2026-05-02T00:00:00Z` and at or before the assessment time `2026-05-03T00:00:00Z`. The earlier export must predate the cutoff and have a distinct ID. Do not fall back to it if the current export fails.
- Pin the exact bytes of each export independently of the candidate evidence. Each fixture is the compact UTF-8 JSON line between fences plus one LF; the Markdown fences are excluded. A digest binds bytes, not source authenticity or reviewer identity.

The local `checkHeldAccessReview(earlierBytes, laterBytes, context)` helper in [the bundled script](../scripts/check-held-access-review-freshness.mjs) accepts both fixtures as buffers (up to 16 KiB each and 16 entries each for grants and approvals). Use this context:

```js
{
  authorizedSourceId: 'syn-register',
  approverId: 'syn-steward',
  reviewerId: 'syn-auditor',
  currentExportId: 'syn-export-b',
  currentNotBefore: '2026-05-02T00:00:00Z',
  checkedAt: '2026-05-03T00:00:00Z',
  earlierSha256: 'ae98710a71fd5342c2ec81b4a520a38f91234c66ece8413e274360b04d6fe271',
  laterSha256: '44dd4d66ed5155b7e3069badab65d694f3c74b5610ef435d24119a44d4f16cca',
}
```

## Earlier export (stale)

```json
{"version":1,"exportId":"syn-export-a","sourceId":"syn-register","exportedAt":"2026-05-01T12:00:00Z","approvals":[{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"}],"grants":[{"grantId":"syn-g1","subjectId":"syn-subject-1","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":null},{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-29T12:00:00Z","review":{"reviewerId":"syn-operator","exportId":"syn-export-a","reviewedAt":"2026-05-01T13:00:00Z"}}},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-30T12:00:00Z","review":{"reviewerId":"syn-auditor","exportId":"syn-export-a","reviewedAt":"2026-05-01T13:00:00Z"}}}]}
```

## Later export (current)

```json
{"version":1,"exportId":"syn-export-b","sourceId":"syn-register","exportedAt":"2026-05-02T12:00:00Z","approvals":[{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"}],"grants":[{"grantId":"syn-g1","subjectId":"syn-subject-1","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":null},{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-29T12:00:00Z","review":{"reviewerId":"syn-operator","exportId":"syn-export-b","reviewedAt":"2026-05-02T13:00:00Z"}}},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-30T12:00:00Z","review":{"reviewerId":"syn-auditor","exportId":"syn-export-b","reviewedAt":"2026-05-02T13:00:00Z"}}}]}
```

## Expected receipt

1. Flag `syn-g1` as an unapproved grant in both exports: approval must match the exact grant tuple, come from the declared approver, and predate or coincide with the grant. A subsequent revocation does not approve the grant.
2. Flag `syn-g2` as self-review in both exports. The reviewer must be declared and distinct from the subject, grantor and revoker. The review annotation accompanies the export: it names that exact export ID and is dated no earlier than its capture and no later than the assessment.
3. Record synthetic revocation evidence only for `syn-g3`, from `syn-export-b` and `syn-auditor`. The independent review of the earlier export remains historical. An omitted grant, an active grant, or a missing review does not establish revocation. The receipt binds accepted evidence to the current export ID and digest; it is not a completion or authorization claim.
