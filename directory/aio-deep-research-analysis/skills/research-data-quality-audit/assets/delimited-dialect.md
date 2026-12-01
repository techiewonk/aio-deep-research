# Profile a delimited file before coercion

Use this opt-in check on a permitted local export when its filename is misleading or when importing it could change padded IDs, numeric notation, or missing-value codes. It reports evidence for review, not a schema or a cleaned copy. It does not change either input.

## Run the check

Keep the lowercase SHA-256 digests of the **exact data bytes** and **exact review-plan bytes** in a trusted local record separate from the files being checked. Obtain the expected data digest from a verified handoff or snapshot, and record the expected plan digest when the plan is reviewed. Do not compute either expected digest from the file currently under review just to make the check pass. Changes to line endings, whitespace, or the UTF-8 BOM change the digest.

From the skill directory, run:

```sh
node scripts/check-delimited-dialect.mjs --profile DATA_PATH DATA_SHA256 PLAN_PATH PLAN_SHA256
```

The UTF-8 JSON plan must contain exactly these keys (values below are examples):

```json
{"schemaVersion":1,"idColumns":[1],"suspectSentinels":["HOLD_AMBER"]}
```

- `idColumns` lists distinct 1-based column ordinals to retain as text. Use `[]` if none were declared. Ordinals are evaluated separately in each candidate dialect; an out-of-range ordinal triggers review.
- `suspectSentinels` lists up to 32 distinct, nonblank text tokens, each up to 128 UTF-16 code units. Use `[]` if none are known. Match is exact after parsing quotes, without case folding, trimming, or Unicode normalization. A match is counted as **unresolved**, separately from empty or whitespace-only cells; it is not marked missing. The checker does not discover undocumented tokens that were not supplied.
- Duplicate JSON keys are rejected, including keys that decode to the same string via JSON escapes.

## Read the evidence

Candidate delimiters are semicolon, comma, tab, and pipe; the extension is ignored. A plausible candidate has a header record and at least one data record, two or more fields, strict double-quote syntax, and a consistent width. Escaped quotes (`""`) and line breaks inside quoted fields are supported. Counts for quoted fields, embedded separator characters and quoted line breaks help explain the interpretation. If two candidates are plausible, the checker reports both and leaves the selected candidate unset. It treats the first record as a header by convention; it does not verify header labels.

The column report uses ordinals only. Declared ID columns and columns with digit strings that start with zero and contain at least two digits get `retainAsText`. Exact repeated ID strings beyond the first instance are counted, skipping blanks and suspect sentinels. For instance, `00309` and `309` remain distinct. Do not merge IDs based on numeric equality. Counts of lexical shapes are not validated types. Outside text-retention columns, a mixture of dot and comma decimals, grouping-like syntax, or a token with an ambiguous grouping/decimal separator triggers numeric review. A mix of year-first hyphenated and year-last slash date shapes triggers date review. Numeric/date-like text mixed with other shapes is also flagged. These checks do not validate dates or determine units, numeric locales, or possible scientific notation. No cell is coerced.

| Exit | Status | Next step |
| --- | --- | --- |
| 0 | `profile-only` | One candidate, no flags in the checks performed. Verify the interpretation before importing. |
| 1 | `review-required` | Resolve competing dialects, column flags or a candidate hitting a work cap before coercion. Confirm sentinel meaning with a data dictionary or owner. |
| 2 | `rejected` | No usable profile. Check pins, file type, quoting, shape, or limits as indicated by the fixed diagnostic codes. |

The checker reads only regular files, at most 512 KiB of data and 8 KiB of plan (one extra byte can be read to detect growth past either cap). It tries at most four parses, each capped at 1,000 data records plus a header and 64 columns. A candidate exceeding a cap is not partially reported. Non-UTF-8 bytes, unsupported controls (including NUL), and recognized PDF or GIF signatures are rejected without format fallback, decompression, or workbook parsing. Valid UTF-8 that looks like a rectangular table is not proof of origin; this is not a universal file-type detector.

Output is one JSON report with candidate and column counts, ordinal decisions, and fixed diagnostic codes. It includes no paths, input digests, header names, cell values, rows, or accepted schema. Review aggregate counts before sharing them; they are not a privacy guarantee. Use the separately retained pins to associate the local report with its inputs.
