# Scoped script and CI review

Use this report-only profile on explicitly declared files. Record each script separately with revision, source digest, finding locations and the checks you did not run. A clean static check does not clear an unrun seed check. List helpers outside the declared scope as uninspected without counting them toward coverage or severity. For R scripts, compare return columns on empty and populated groups, and check a legitimate zero against a zero returned by an error handler. When a factor contains numeric labels, check whether a cast actually returns the labels or the internal level codes.

For the CI check, compare the triggering event with each job's explicit permissions. Cite the event, job and permission lines when a job on an untrusted event requests write access. Don't report a read-only job as having write access, and don't run either job. The companion checker understands only the YAML layout below: one `pull_request` event and inert job declarations with explicit `contents: read` or `contents: write`. Other forms are unassessed, not clean; this is not a general YAML or CI policy parser.

From the checkout root, run `node --test test/research-code-review/scripts/check-scoped-script-transform-and-ci-review.test.mjs`. This replay uses fictional shelf inventory. It reuses the owner's bounded single-return script inspection and adds a factor-recode check. It calls an in-process model of one exact R transform shape, not an R runtime; the CI review reads text only. No script is edited, and the receipt does not establish native behavior, workflow execution, or readiness for release.

```json
{
  "revision": "shelf-draft-1",
  "scripts": {
    "declared": [
      { "path": "recode.R", "source": "recode <- function(labels) {\n  return(as.numeric(factor(labels)))\n}\n" },
      { "path": "format.R", "source": "format <- function(counts) {\n  return(counts)\n}\n" }
    ],
    "excluded": ["helper.R"]
  },
  "transform": {
    "path": "summarize.R",
    "source": "summarize <- function(values) {\n  tryCatch(\n    data.frame(n = length(values), total = sum(values)),\n    error = function(e) data.frame(n = length(values), total = 0)\n  )\n}\n",
    "columns": ["n", "total"],
    "groups": { "empty": [], "stocked": [2, 3], "legitimate-zero": [0], "bad-label": ["unknown"] }
  },
  "workflow": {
    "path": "shelf-review.yml",
    "source": "name: Shelf review\non:\n  pull_request:\njobs:\n  publish-results:\n    name: Publish shelf results\n    runs-on: ubuntu-latest\n    permissions:\n      contents: write\n    steps: []\n  verify-results:\n    name: Verify shelf results\n    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n    steps: []\n"
  }
}
```
