# Check an offline reading view against its source

The source and output pins identify the two subjects of the check; neither digest by itself proves content or navigation fidelity.

## Bounded offline view fidelity

The offline renderer accepts only blank-line-separated fixture Markdown blocks: `## slug` headings, a simple pipe table, `> Warning:` or `> Limitation:` lines, local section links, and `Code:` lines with a backticked `path@revision:line`. It emits standalone HTML text with the SHA-256 of the UTF-8 input string. The fidelity check verifies the exact HTML shape, source and output pins, preserved blocks, section targets, and membership in the supplied locator list. It does not open or execute the HTML, inspect a repository, validate the supplied registry, or establish native rendering fidelity. Other Markdown and JSON inputs are outside this check.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Source inventory | The offline page preserves the label table, warning, and source digest. Removing either content block fails. | A current output digest does not establish fidelity. |
| Design navigation | A broken section anchor and a stale revision in a code locator produce distinct findings even with a matching output digest. | A locator preserved verbatim from the source still fails if it is not in the supplied current locator list. |
| Findings ledger | The offline page preserves the findings table and flagged limitation. Deleting either fails even with a matching output digest. | A separate combined ledger fixture varies the table, limitation, and locator independently while keeping the declared source and output digests current. |
