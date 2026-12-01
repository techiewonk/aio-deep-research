# Diagnose problems in a held BibTeX draft

Run from the repository root:

```sh
node skills/research-bibliography-management/scripts/check-bibtex-repair.mjs returned.bib
```

The checker reads one local file and prints a JSON report to stdout. It does not edit the input, generate repaired BibTeX, choose a replacement key, or merge entries. If you save the report, use a **different** filename; shell redirection to the input would overwrite it before Node starts.

| Exit | Meaning |
| --- | --- |
| `0` | `no-findings`: the supplied draft passed this limited syntax and key scan. |
| `1` | `needs-review`: the report lists findings. When `scanComplete` is false, the findings cover only the inspected prefix. |
| `2` | Input or usage refused; stderr explains why and there is no report. |

## Read the evidence

`bibtexSha256` identifies the exact bytes read, including their original line endings. Findings appear in source order. `field` is a supported BibTeX field name, `citationKey`, or `entry`. `at` gives a 1-based line and UTF-16 column in that file. A missing field brace points to the expected opening position or the unclosed value's opening brace; an extra brace points to the surplus delimiter. An unclosed entry also gives its `opening` position.

For example, this draft yields `malformed-braces` at the first `title` and `duplicate-literal-key` at the second `Lantern` header. The duplicate finding's `first` locator points to the first spelling. If the second header says `lantern`, it yields `citation-key-case-collision` instead: the two spellings are not literal duplicates.

```bibtex
@misc{Lantern,
  title = {{Paper lantern},
}
@misc{Lantern,
  title = {{Snow lantern}},
}
```

The scanner can continue after an error confined to a recognized field line or an isolated surplus closing brace. Entry recovery depends on separate line boundaries: if a header-like line appears before the current entry terminates, or an unrecognized line makes the boundary uncertain, the scan stops instead of guessing which entries follow. `entryCount` counts recognized headers, not valid or complete records. Review the located source lines in a copy and rerun the checker; keep the original and its report for comparison.

## Limits

- Use a regular local UTF-8 file without a BOM, up to 20 MiB, with LF or CRLF. The scanner stops at 512 recognized entries or before the next line after 2,048 findings have accumulated; a limit marker says when the remainder was not inspected.
- The reviewed format is `@article{Key,` or `@misc{Key,` on its own line, one field per line as `  field = {value},` (two leading spaces), and a standalone `}`. Empty lines are permitted between entries. Supported fields are `title`, `author`, `editor`, `year`, `note` (`Version: …`), `journal`, `volume`, `number`, `pages`, `doi`, and `pmid`. Values use the reviewed export's literal escapes, optional title protection braces, and `{Family}, {Given}` name lists. The scan does not check that all expected fields are present.
- Comments, directives such as `@string` and `@preamble`, quoted or bare values, concatenation, multiline values, parenthesized entries, other types and fields, and arbitrary TeX commands are unsupported. The scanner does not run TeX. Its brace evidence is relative to the reviewed line format, not a diagnosis of arbitrary BibTeX.
- A clean report does not show that this file came from the intended worklist or preserved its values. Use the [pinned BibTeX round trip](../SKILL.md#check-a-local-bibtex-round-trip) for that comparison. Resolve DOI and version conflicts separately. Neither check authenticates metadata nor assesses whether a citation supports a claim.
