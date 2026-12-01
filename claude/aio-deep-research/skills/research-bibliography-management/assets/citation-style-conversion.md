# Convert citations between styles

Convert from structured records, never by rewriting formatted references. Formatted text loses information (given names, issue numbers, DOIs) that a style may need.

## Procedure

1. **Start from the normalized records** (CSL-JSON, RIS, or BibTeX) kept by this skill, at an exact revision. If only formatted references exist, parse them into records first and mark parsed fields as unverified.
2. **Name the target style exactly**, with its edition or the venue's style file (for example APA 7th edition, Chicago author-date 17th edition, IEEE, Vancouver, MLA 9th edition, or a venue CSL file at a recorded version).
3. **Check required fields for that style** before formatting. Common gaps:

   | Style family | Often-missing fields |
   |---|---|
   | Author-date (APA, Chicago author-date) | Full publication date for preprints and web sources; DOI |
   | Numeric (IEEE, Vancouver) | Abbreviated journal titles; page ranges or article numbers |
   | Author-page (MLA) | Container titles; access dates for web sources |

4. **Format with a citation processor** and the named style file. Do not hand-format.
5. **Update in-text citations together with the reference list.** Author-date and numeric styles differ in in-text form and in list order; numeric styles also renumber by first citation.
6. **Verify the result**: every in-text citation resolves to one entry, every entry is cited, ordering follows the style, and identifiers (DOI, PMID, arXiv ID) survive the conversion.

## Record

Keep the source record revision, the target style and its version, fields added or corrected, and the verification results. Citation content checks (does the source support the sentence?) remain with `research-citation-verification`.
