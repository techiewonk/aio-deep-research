# research-ai-use-disclosure references

Worked examples and method guides for the research-ai-use-disclosure skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="ai-usage-log"></a>

## AI usage log

Keep the log from the start of the project; reconstructing it at submission time misses uses. Store it with the project records, not in the manuscript.

### Columns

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

### Notes

- Log confidential or personal data shared with a tool separately, with the data-governance decision that allowed it (see `research-ethics-and-data-governance`).
- Peer reviewers have their own rules: many venues forbid uploading a manuscript under review to AI tools. Log review assistance only where allowed.
- Spelling and grammar checkers built into word processors are usually exempt; record them if the policy does not say so.

<a id="disclosure-policy-checklist"></a>

## Disclosure policy checklist

Answer each question from the policy text itself, and record the source and the date you read it.

| Question | Record |
|---|---|
| Is a disclosure required, and for which uses? (Some policies exempt language editing.) | `requiresDisclosure`, exemptions |
| Where must it appear: methods, acknowledgments, a dedicated section, the cover letter, the submission form? | `location` (one or more) |
| What must it contain: tool name, version, purpose, sections affected, human oversight, responsibility statement? | `requiredFields` |
| Which uses are prohibited or need editor approval (for example AI-generated images, AI-written peer reviews, AI as an author)? | `prohibitedPurposes` |
| Does the policy require keeping prompts or outputs available on request? | retention note |
| Does it apply to supplementary material, code, and data as well as the text? | scope note |
| For theses: does the university require a signed declaration or a specific form? | form name and version |

### Statement pattern

> During the preparation of this work the authors used [tool, version] for [purpose] in [sections or artifacts]. After using this tool, the authors reviewed and edited the content as needed and take full responsibility for the content of the publication.

Add one sentence per tool or purpose when there is more than one. Adjust to the wording the policy prescribes; the policy's own template takes precedence.
