---
name: research-ai-use-disclosure
description: Record which AI tools were used in a research project, for what, and with what human review, then draft and check the AI-use disclosure statement a journal, conference, funder, or university requires. Use when preparing a submission, thesis, or grant that must declare generative AI use, or when checking a draft statement against a venue's policy.
---

# Disclose AI use in research outputs

Most journals, conferences, funders, and universities now ask authors to declare how AI tools were used. Policies differ: some require a statement in the methods or acknowledgments, some prohibit specific uses (for example AI-generated images or AI as an author), and many require that a human checked every AI-assisted output. This skill keeps a usage log during the project and turns it into a statement that matches the policy of the place you are submitting to.

## Required inputs

- The AI usage log for the project (see below), or enough information to reconstruct it.
- The exact policy text that applies, with its source and the date you read it: the venue's author guidelines, the funder's rules, or the university's regulations. Policies change; do not rely on memory of a policy.
- The output being submitted, at an exact revision, and its section structure.

## Method

1. **Keep a usage log while you work.** One row per use: tool and version, date, purpose category, the sections or artifacts affected, and how a human checked the output. Purpose categories: `language-editing`, `translation`, `literature-search`, `summarization`, `code`, `data-analysis`, `figure-generation`, `text-generation`, `idea-generation`, `review-assistance`. See the [usage log guide](references.md#ai-usage-log).
2. **Read the applicable policy** and record: whether disclosure is required, where the statement goes, the fields it must contain, prohibited uses, and whether AI may be listed as an author (it generally may not; authors remain accountable).
3. **Check the log against the policy.** Flag every logged use that the policy prohibits or restricts. A prohibited use must be removed from the output, redone without AI, or cleared with the editor before submission; a statement cannot cure it.
4. **Draft the statement** from the log, not from memory. Name each tool and version, what it was used for, which parts of the work it affected, and how authors verified the output. State that the authors take responsibility for the content. Follow the policy's required location and wording.
5. **Check the statement** with the [disclosure checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-ai-use-disclosure/scripts/check-ai-use-disclosure.mjs): every logged tool and purpose appears, required fields are present, no prohibited use is logged, and human review is recorded for every generated output.
6. **Disclose in every place the policy requires**, for example the cover letter, the submission form, and the manuscript itself, using consistent wording.

## Local example and acceptance check

The [synthetic disclosure record](assets/synthetic-disclosure.json) holds a usage log, a policy summary, and a draft statement. From the skill directory, run:

```sh
node scripts/check-ai-use-disclosure.mjs < assets/synthetic-disclosure.json
```

The checker reads one version-1 JSON record (up to 64 KiB) from standard input and prints a JSON receipt. Exit 0 means every check passed; exit 2 means the record is well formed but the statement or log fails a check (each failure is listed); exit 1 means the input is malformed. The checker compares the record with itself. It does not read the policy source, judge whether a use is acceptable, or verify that a human review actually happened.

## Handoff

Return the usage log, the policy record (source, date read, requirements), the statement, the checker receipt, and any prohibited uses with their resolution. `research-submission-packaging` places the statement in the submission package.

## Acceptance check

- The statement is drafted from the log and names every tool and purpose in it.
- Every policy requirement is met or recorded as a blocker.
- No prohibited use remains unresolved.

See the [policy checklist](references.md#disclosure-policy-checklist) for questions to answer from the policy text.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
