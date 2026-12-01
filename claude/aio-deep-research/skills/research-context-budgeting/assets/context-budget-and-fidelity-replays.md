# Local context budget checks

Use these checks to rehearse context selection and compaction against synthetic, preloaded inputs. The helper does not retrieve files, call a provider, send a handoff, or authorize release. Page counts are supplied estimates, not measured context consumption.

From the source checkout root (Node 22+):

```sh
node --test test/research-context-budgeting/scripts/check-context-budget-and-fidelity.test.mjs
```

The checkout tests are not part of the installed skill. The helper is an ES module under this skill's `scripts/` directory; it accepts buffers and logical IDs, not paths to open. A pin is an ID in a caller-supplied snapshot and the lowercase SHA-256 of its original bytes. Verify the pin against that same snapshot, not against a newer copy.

## Select and hand off context

- **Shared read allowance.** Pass proposals in review order to `planReads`. Under a cap of 20 pages, the first two eight-page records use an estimated 16 pages and leave four. The first over-cap proposal stops the batch before its bytes are looked up. The ledger flags unresolved coverage, records whether each skipped item is required, and retains its pin for a separate recoverability check. A stale pin does not become a citation; report an over-cap required dependency without inferring its contents.
- **Proposed handoff.** Give `proposeHandoff` a permitted field-ID set, a review time and a maximum age in the same units as field timestamps. Include only fresh public values from those IDs. Use non-sensitive schema keys in the exclusion log; the log records reasons without including excluded values. A proposal is not a transfer or approval.

## Check changes to retained context

- **Summary fidelity.** Give `checkSummary` the original and candidate UTF-8 buffers and independently pinned required lines. It reports byte counts for both versions and fails if a required line cannot be verified or is omitted. In the fixture, a 56-byte guide retains the headline number but drops the external-release stop from the 113-byte original. Keep that finding open rather than treating the shorter guide as equivalent.
- **Static instruction inventory.** `inventoryInstructions` counts bytes by logical file and category from the explicit allowlist. A duplicate is the same nonblank line in more than one allowed file, treating CRLF and LF alike for comparison but not for byte counts. The fixture inventories three synthetic files and ignores the out-of-scope entry. Runtime-loaded instruction cost stays **unobserved**; static bytes are not a token or runtime measurement.
- **Overflow and pressure.** `compactContext` subtracts the reserve before assigning space and places mandatory clauses first. With 20 pages, four reserved, a 12-page clause and an eight-page appendix, the clause fits but the appendix does not; the appendix pin is kept. At the inclusive pressure threshold (requested pages divided by usable pages), trim optional prose and keep a pin to the original bytes containing the limitation. A missing or changed pin blocks compaction rather than hiding an unresolved limitation.

The fixtures cover the original and consolidated criteria in frozen packet `B-ecf411b99f492a94`, fragments `F-607325602d59c546` and `F-c0db8e13dc568e90`. They do not observe live retrieval, deployment, release, or delivery.
