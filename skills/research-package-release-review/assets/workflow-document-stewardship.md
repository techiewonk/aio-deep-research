# Workflow document stewardship

Use this offline exercise to review one synthetic protocol-routing page against one pinned route record. A stale phase link or missing owner stays **pending review**. The checker reports proposed changes; it does not assign an owner, edit the page, follow the link, or archive anything.

## Synthetic inputs

Use the bytes inside each fence, excluding the fence itself. In the Markdown fixture, replace `{{OPEN}}` with a literal opening parenthesis to reconstruct the pinned example link. Both blocks are UTF-8 with LF line endings and one final LF. The `phases/` locators are fictional; no target files or network access are needed.

`usage.md` · SHA-256 `15a8da298621805c6074eb5f1852693bf0a9338c50f0105e538f7595e6710077`

```markdown
# Lantern protocol routing
Route: lantern-calibration

[Phase instructions]{{OPEN}}phases/lantern-old.md#setup)
```

`route.json` · SHA-256 `9f3a9bb9d0b355736ba5bab1abb8a11e2f5726b4531d24c2f751a1b6d633501c`

```json
{"route":"lantern-calibration","currentLocator":"phases/lantern-calibration.md#setup","accountableRole":"Protocol routing maintainer"}
```

## Run the check

From an ES module with access to the skill directory and the two fixture files, adjust the paths in this example as needed. Pass the independently recorded pins; do not recompute them from suspect inputs and treat the result as verification.

```js
import { readFileSync } from 'node:fs';
import { checkWorkflowDocumentStewardship } from './skills/research-package-release-review/scripts/check-workflow-document-stewardship.mjs';

console.log(checkWorkflowDocumentStewardship({
  usageBytes: readFileSync('usage.md'),
  usageSha256: '15a8da298621805c6074eb5f1852693bf0a9338c50f0105e538f7595e6710077',
  routeBytes: readFileSync('route.json'),
  routeSha256: '9f3a9bb9d0b355736ba5bab1abb8a11e2f5726b4531d24c2f751a1b6d633501c',
}));
```

The checker accepts up to 4 KiB per buffer. The page must use the profile above; to represent a recorded owner, insert an `Owner: <name or role>` line immediately after `Route:`. Wrong pins, unsupported page formats, and incomplete or mismatched route records produce errors, not recommendations. This is not a general Markdown link checker or proof that a destination exists.

## Review handoff

- **Link:** Line 4 points to `phases/lantern-old.md#setup`, which differs from the pinned record. Proposed replacement: `phases/lantern-calibration.md#setup`.
- **Ownership:** No owner is recorded in the page. Proposed accountable role: **Protocol routing maintainer**. This is not an assignment.
- **Status:** `pending-review`; `documentChanged: false`; `archived: false`. A reviewer still needs to confirm the role and the replacement before deciding whether to change the page.
