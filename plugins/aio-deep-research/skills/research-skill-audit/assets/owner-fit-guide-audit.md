# Audit a pinned set of skill catalog guides

Use this read-only check during the `research-skill-audit` inspection of dangling resources and readiness (R44). The inputs are a pinned set of guides that accompany a skill catalog, not a site or a repository to crawl. The report is evidence for catalog stewardship, not a sign-off on accessibility. It shares the existing documentation reference check for normalized page and heading targets. Unlike the catalog's restriction-before-action check, this report computes shortest guide-to-guide distances from one entry.

From the checkout root, run `node --test test/research-skill-audit/scripts/check-owner-fit-guide-audit.test.mjs`. The checker takes a caller-supplied revision label, an entry path, and a map of canonical relative `.md` paths to text. It uses only those texts; it does not verify the revision independently or read referenced files. Keep real source identities and revision evidence in the private audit record. In the fictional fixture below, each array element is one guide line, starting at line 1.

- Check ATX heading level jumps and simple inline Markdown links outside code. Group repeat occurrences of the same normalized generic label within a guide and report each occurrence. Use a bounded heading slug convention (lowercase ASCII, spaces replaced with hyphens, punctuation stripped except hyphens and underscores, numeric suffixes for collisions). This is not a CommonMark parser or a general renderer slug implementation. Custom IDs, reference-style links, non-ASCII heading slugs, and complex inline markup are not supported.
- Confirm that a closed Mermaid fence has an evident description signal (`accDescr:` with inline text), or queue the opener for manual review. Reviewers still decide whether the alternative conveys the diagram's meaning. Other diagram formats and surrounding prose are outside the heuristic.
- Resolve same-guide fragments and relative Markdown links against the provided set. A known page can be reachable even if its fragment is broken; report the fragment separately at the link line. An orphan is a supplied guide with no directed path from the entry. External references are marked unchecked; no URLs are fetched. Absolute paths, destinations with queries, and non-Markdown resources are outside this replay.

```json
{
  "revision": "fictional-catalog-guide-set-v1",
  "entry": "index.md",
  "guides": {
    "index.md": [
      "# Guide index",
      "",
      "### Starting points",
      "[Click here]\u0028method.md#method-overview) [Click here]\u0028#starting-points)",
      "[Click here]\u0028https://example.invalid/reading)",
      "[Unavailable local section]\u0028#no-such-section)",
      "[Method details]\u0028method.md#method-overview)",
      "",
      "```mermaid",
      "flowchart LR",
      "  A --> B",
      "```",
      "",
      "```markdown",
      "###### Ignore this heading",
      "[Click here]\u0028orphan.md#unlisted-notes)",
      "```",
      "Example text: `[Unlisted notes]\u0028orphan.md#unlisted-notes)`.",
      "[Domain outside the set]\u0028//example.invalid/orphan.md#unlisted-notes)"
    ],
    "method.md": [
      "# Method overview",
      "[Screening guide]\u0028steps/screening.md#screening)"
    ],
    "steps/screening.md": [
      "# Screening",
      "[Review guide]\u0028../review.md#review)",
      "[Method overview]\u0028../method.md#method-overview)"
    ],
    "review.md": [
      "# Review",
      "[Missing appendix section]\u0028appendix.md#absent-details)",
      "[Review notes]\u0028#review-notes)",
      "## Review notes"
    ],
    "appendix.md": [
      "# Appendix details",
      "[Return to the entry guide]\u0028index.md#guide-index)",
      "~~~mermaid",
      "accDescr: The summary points to the appendix details.",
      "flowchart LR",
      "  A --> B",
      "~~~"
    ],
    "orphan.md": [
      "# Unlisted notes",
      "[Return to the entry guide]\u0028index.md#guide-index)"
    ]
  }
}
```
