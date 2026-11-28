---
name: research-evidence-extraction
description: Record a claim-bearing excerpt from a designated source version with exact locators and limitations, without treating excerpt identity as claim support.
---

# Extract auditable evidence

Use only text the project is permitted to retain. Keep the work identifier, version, page or section label, exact excerpt, supported proposition and limitations separate. A DOI match or a verbatim excerpt does not show that a manuscript claim follows from it. An extraction reviewer must assess that separately.

For authorized local UTF-8 text, run `node scripts/excerpt.mjs SOURCE REQUEST > evidence.json`. The JSON request contains `schemaVersion: 1`, `sourceId`, `locator`, `sha256`, and integer `start` and `end` offsets in Unicode code points, with end exclusive. The command verifies the source bytes and copies the selected span. It does not download or parse PDFs, judge entailment, or export restricted evidence.
