# Local revision review replays

From the source checkout root, run `node --test test/bundle-309696fddba0e1c9.test.mjs`. The fixture helper is `scripts/check-bundle-309696fddba0e1c9.mjs` relative to this skill. These checks use original, fictional tray-label records and packet B-309696fddba0e1c9's criteria. They neither invoke upstream code nor authenticate any external decision.

## F-0acee2d9a8522725: Tutorial alignment and offline reading views

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Tutorial alignment | One of two exercises depends on untaught grouping. The TODO tells the author what to teach or remove and names the exercise and objective to retest. | Editing the exercise does not clear it. A retest must match the exercise, concept, objective, and candidate record and actually pass. |
| Source inventory | The offline page preserves the label table, warning, and source digest. Removing either content block fails. | A current output digest does not establish fidelity. |
| Design navigation | A broken section anchor and a stale revision in a code locator produce distinct findings even with a matching output digest. | A locator preserved verbatim from the source still fails if it is not in the supplied current locator list. |
| Findings ledger | The offline page preserves the findings table and flagged limitation. Deleting either fails even with a matching output digest. | A separate combined ledger fixture varies the table, limitation, and locator independently while keeping the declared source and output digests current. |

For tutorial records, pass an `objective` with `id` and `teaches`, and `exercises` with `id` and `requires`. Keep the prior tutorial and target intact when recording a retest on the candidate. Tutorial pins hash the fixture's JSON serialization, not a general canonical JSON format.

The offline renderer accepts only blank-line-separated fixture Markdown blocks: `## slug` headings, a simple pipe table, `> Warning:` or `> Limitation:` lines, local section links, and `Code:` lines with a backticked `path@revision:line`. It emits standalone HTML text with the SHA-256 of the UTF-8 input string. The fidelity check verifies the exact HTML shape, source and output pins, preserved blocks, section targets, and membership in the supplied locator list. It does not open or execute the HTML, inspect a repository, validate the supplied registry, or establish native rendering fidelity. Other Markdown and JSON inputs are outside this check.

## F-23464608d8ae1dbf: Shared fixes and skill obligations

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Normalization matrix | Reports A and B share a normalization defect. A normalization pass clears their two label symptoms; a failed filter check leaves B partial. | A single root pass carries only to symptoms linked to that root. Old-candidate and wrong-fixture filter observations do not clear B's independently unverified symptom. |
| Shared parser | One frozen fixture checks parsing two tray tokens and clears two linked symptom entries. B turns from partial to cleared only after its filter gets a separate pass. | Uses the same root-to-symptom rules as the normalization matrix, with a distinct parser observation. |
| Candidate comparison | Both toy patches rerun the same fixture and keep separate candidate pins; only the second fixes the filter. The first stays partial. | The comparator cannot borrow evidence from another candidate. |
| Skill change ledger | A shorter skill moves a pinned reference but removes a mandatory stop. The move is accepted, the stop is blocked, and formatting stays green. | Restoring the stop changes the obligation disposition, not formatting. Stale relocation observations or changed reference bytes keep the move unverified. |

The matrix binds each root observation to exact fixture and candidate bytes, then summarizes each report from its symptom rows. A `partial` report has both cleared and open symptoms. `unverified` means there was no unique matching observation; it is distinct from a failed retest. The helper reads observations, not candidate programs; the tests compute their observations from in-memory fixture data.

The skill replay uses explicit `STOP`, `OUTPUT`, and `REF` markers with stable IDs. A moved reference needs identical old and new content bytes and a relocation record binding its ID, paths, content digest, and both skill digests. Formatting checks the local marker syntax only. Keep the per-entry ledger even when its overall result is blocked. A synthetic relocation record is not human approval or proof of release readiness.
