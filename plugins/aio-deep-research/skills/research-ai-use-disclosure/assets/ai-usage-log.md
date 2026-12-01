# AI usage log

Keep the log from the start of the project; reconstructing it at submission time misses uses. Store it with the project records, not in the manuscript.

## Columns

| Field | Content |
|---|---|
| `id` | Stable row identifier, for example `u1`. |
| `tool` | Product or model name as the vendor names it. |
| `version` | Model or product version, or the access date if no version is shown. |
| `date` | Date of use (ISO 8601). |
| `purpose` | One category: `language-editing`, `translation`, `literature-search`, `summarization`, `code`, `data-analysis`, `figure-generation`, `text-generation`, `idea-generation`, `review-assistance`. |
| `affects` | Sections, files, or artifacts the output went into, for example `Introduction`, `analysis/model.py`, `Figure 2`. |
| `generatedContent` | `true` if the tool's output went into the work as text, code, images, or data; `false` if it only informed a human decision (for example a search that a person then read). |
| `humanReview` | How a person checked the output: who and what was checked. Required when `generatedContent` is `true`. |

## Notes

- Log confidential or personal data shared with a tool separately, with the data-governance decision that allowed it (see `research-ethics-and-data-governance`).
- Peer reviewers have their own rules: many venues forbid uploading a manuscript under review to AI tools. Log review assistance only where allowed.
- Spelling and grammar checkers built into word processors are usually exempt; record them if the policy does not say so.
