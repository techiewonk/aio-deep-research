# Check tutorial changes on exact revisions

Use the corresponding fictional fixture for each check. A flag or passing retest here is not approval to publish the tutorial.

## Stale demo references

Pin the demo filename and its content digest. Rename the fixture entry without changing its payload. Pass the old and current names and a page-text map to `staleDemoReferences`. The fixture references filenames as inline code or exact link targets; `Caption: ` and `Nav: ` identify their respective roles. Record the page, line, role, stale name and expected name. This is flag-only: compare every page digest with its prior pin, including the unrelated page with a similar filename. This check does not render media or rebuild a site.

## Objective exercise alignment retest

For tutorial records, pass an `objective` with `id` and `teaches`, and `exercises` with `id` and `requires`. Keep the prior tutorial and target intact when recording a retest on the candidate. Tutorial pins hash the fixture's JSON serialization, not a general canonical JSON format.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Tutorial alignment | One of two exercises depends on untaught grouping. The TODO tells the author what to teach or remove and names the exercise and objective to retest. | Editing the exercise does not clear it. A retest must match the exercise, concept, objective, and candidate record and actually pass. |
