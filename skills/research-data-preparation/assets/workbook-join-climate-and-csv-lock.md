# Offline data preparation checks

Use these checks to keep a data handoff open when joins, comparison metadata, or revisions do not reconcile. The [checker module](../scripts/check-workbook-join-climate-and-csv-lock.mjs) exports four small workflows for the fixture shapes below. None retrieves or validates real datasets.

From the repository root, run `node --test test/research-data-preparation/scripts/check-workbook-join-climate-and-csv-lock.test.mjs`. For the spreadsheet check, explicitly set `AIO_FRAGMENT_XLSX=1` after confirming that `python` on PATH and its `openpyxl` package are trusted and already installed. In PowerShell, prefix the command with `$env:AIO_FRAGMENT_XLSX = '1';`. Without opt-in, the spreadsheet check is skipped, not passed. The opt-in constructs and reopens toy XLSX bytes in memory; no workbook path is accepted.

| Check | Guide |
| --- | --- |
| `joinToyTables` | [Workbook and CSV joins](workbook-join-climate-and-csv-lock.md#workbook-and-csv-joins) |
| `climateReceipt` | [Climate comparability](workbook-join-climate-and-csv-lock.md#climate-comparability) |
| `lockToyCsv` / `verifyToyCsvLock` | [Logical CSV lock](workbook-join-climate-and-csv-lock.md#logical-csv-lock) |
| `sampleMatrixReceipt` | [Sensor sample join](sample-matrix-lineage.md#sensor-sample-join) |

The join count audit is separate from row-content assertions. The climate comparison uses only two artificial series and does not implement general calendar, CF, CMIP6 or file-format handling. The logical lock is not an approval record, and the matrix check is not a provider adapter. Digests bind the observed fixture bytes or serialized records; they do not certify their origin.

## Workbook and CSV joins

Read `Observations` and `Stations` from the workbook, then join the CSV zone labels. Declare both joins many-to-one and apply the [duplicate lookup key rule](../SKILL.md#offline-r24--r25-example) before expanding rows. Recount the serialized export and retain the receipt with its digest. A duplicate station or zone with repeated left keys is rejected. Four rows export: two fully matched and two unmatched. The receipt also records unused lookup rows per stage.

The fixture reopens the serialized export. The separate R25 count audit does not validate workbook row contents. Without the opt-in above, the workbook check is skipped.

## Climate comparability

Pin the model, experiment, revision, calendar, unit and reference year for each series. Declare comparison months and positive cell weights. Align these toy month-end values by month label only after validating each label against its own calendar. Convert the pinned scenario values from `K` to `degC` before differencing. The naive date join is refused. The four differences are 2, 4, 4 and 8 degrees with respective weights 1, 3, 1 and 3; the expected anomaly is 5.25 degrees.

Only the declared artificial calendars, units, scenario and baseline are covered. No general calendar or native-format support is implied.

## Logical CSV lock

Retain the original lock and record both raw and logical digests. The limited dialect accepts unquoted ASCII tokens and empty data cells, preserves column order, row order and cell text, and treats LF and CRLF as equivalent. Review changes before issuing a new lock. CRLF changes the raw digest but not the logical digest. Changing `02` to `2` blocks reuse under the old lock; an explicit new lock is required.

The lock binds logical content for this dialect; a matching lock or a relock does not authorize reuse.
