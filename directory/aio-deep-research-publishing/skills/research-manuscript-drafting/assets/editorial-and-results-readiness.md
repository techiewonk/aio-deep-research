# Local manuscript handoff checks

Use these checks on structured review records before drafting or accepting Results. The acceptance fixture uses only fictional route-board rehearsals and supplied declarations. It does not check scientific support, estimate privacy risk, authenticate decisions, evaluate real readers, or send or publish drafts.

## Editorial profile

Separate permission to examine an exemplar, confirmation of a scoped preference, and approval to apply a draft edit. Pin the profile and the draft separately. A required notation violation or unexplained novice term is different from optional rhythm advice. Record the disposition against both pins; even `accept` does not mean the text was edited. Review each register on its own terms. Do not use style diagnostics as evidence of authorship or identity.

For the structured learning exercise, assign each exemplar an ID, genre, excerpt, and explicitly observed style fragments. A permit pins that record and names either `derive` or `review`. An unpermitted or stale sample has no influence. Propose a scoped preference only if at least two distinct permitted derivation records support it and no competing observation also reaches that threshold. Keep exact supporting fragments and pins with each proposal. Review held-out records independently, reporting drift or missing observations without promoting a proposal or revising it from the held-out input. Pins here hash UTF-8 `JSON.stringify` output; changing a field or its order requires a new pin.

Reuse the existing two-exemplar, genre-conflict, and frozen editorial gate replays. They keep report and outreach abbreviation rules distinct, take the effect and caveat from the held result rather than the exemplars, and reject uncertainty or disclosure changes even when the register revision is approved.

## Outreach

If a reviewer records unresolved identification risk, the public-use decision is missing, or the fictional facts have not been marked redacted, withhold draft preparation. Do not copy the detail that triggered the hold. The helper consumes these states; it does not make the privacy or authorization determination. With the fictional prerequisites recorded, prepare separate local takes: planners get a possible next evaluation, clinicians get a reminder that the comparison is not individual advice. Carry the same comparison, sample restriction, uncertainty, and noncausal interpretation in both. Do not bring candidate headlines or quotes into the local drafts. The existing held two-audience replay checks changes to the drafts themselves, including a causal headline or unapproved quote. A reader-understanding check remains open without actual reader evidence.

## Subsection evidence readiness

Seed each subsection's binding rows from notes keyed by subsection and evidence slot. Count distinct sources with current matching locators, not repeated citations. A single-source exception names the exact subsection, slot, source, recorded decision, and reason. On reseed, keep reviewed rows unchanged but recheck them against the current notes. Send coverage shortfalls with available unbound sources to mapping; send shortfalls with no additional extracted source to extraction. Required gaps block their own subsection only. Optional gaps remain warnings. This prewrite check does not replace the existing manuscript plan's claim and source-span checks or validate the substance of support.

## Comparative Results

Start with a held Methods identity and the complete run roster. Order Results as primary, supporting, validation, then sensitivity; do not promote a more favorable sensitivity estimate. Bind each row by run ID to its locator, interval, method, experiment family, unit and origin. Show whether each comparison is absolute (`estimate - baseline`, in the result's unit) or relative (`100 × (estimate - baseline) / baseline`, in percent). This toy checker expects exact integer deltas, not a publication rounding policy. Identify independent reproduction separately from original results in the caption. Preserve the observational qualification and tie each sensitivity row to the assumption it probes. A matching figure alone does not establish provenance.

## Checkout tests

From the checkout root, run the shared fixture and its reused local suites:

```sh
node --test test/research-manuscript-drafting/editorial-and-results-readiness.test.mjs test/research-manuscript-drafting/scripts/check-editorial-preference-replay.test.mjs test/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.test.mjs test/research-manuscript-drafting/assets/two-audience-result-handoff.test.mjs
```

Leave the two-audience suite's optional Pandoc variables unset for the offline text replay. The checks return findings and handoff records only; they do not apply edits or authorize release.
