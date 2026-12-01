# Local evidence item report

From the `research-evidence-synthesis` skill directory, run this with Node.js to convert a small reviewed worklist. The example uses a fictional maze puzzle; it needs no files, services, or packages.

```sh
node --input-type=module -e 'import {buildEvidenceReport} from "./scripts/build-evidence-item-report.mjs"; const result = buildEvidenceReport({schemaVersion:1,schema:{categories:[{name:"Maze",aliases:["迷宫"]}],fields:[{name:"Moves",aliases:["步数"]}],contentsMetrics:["Moves"],uncertaintyMarkers:["待确认"],hideUncertain:true},items:[{id:"p1",category:"迷宫",fields:[{name:"步数",value:18,uncertaintyMarker:"待确认"}]}]}); console.log(result.markdown);'
```

`buildEvidenceReport(input)` takes a parsed version 1 JSON worklist. It returns `markdown`, the normalized `items` (including each untouched original item), a `normalization` log and an `uncertainty` list. Retain these records together; the report is not a substitute for the original extractions.

- Declare category and field spellings as `{name, aliases}`. Use exact reviewed spellings; no case folding, translation, or guesses. A spelling may be registered only once per definition list. Unknown categories are flagged. Undeclared fields are logged and preserved in the returned object, not displayed as canonical fields.
- Give each item a unique ID starting with a lowercase ASCII letter or digit and containing only lowercase ASCII letters, digits or hyphens (up to 64 characters). The converter uses that ID for its Markdown anchor, independent of sorting and labels. View the report in a Markdown renderer that supports tables and permits explicit HTML anchors; renderers that strip those anchors may not navigate the links.
- Supply fields as `{name, value}` or `{name, value, uncertaintyMarker}`. Values may be nested JSON; supported nested values render as compact JSON text. Declare marker spellings in `uncertaintyMarkers`; an undeclared marker or two fields resolving to the same name is an error. An unmarked value is not a finding of certainty.
- Select up to eight distinct canonical field names in `contentsMetrics`. That order becomes the contents table column order. A dash means absent or hidden from that display, not zero. With `hideUncertain: true`, uncertain values are omitted from the contents and item body but preserved in item records and the appendix, where each entry links to its item and retains its marker and value. With `false`, declared uncertain fields also display with an uncertainty label.

The module accepts 1–128 rows, up to 64 fields per row, and bounded JSON depth and size. Validate the original JSON before parsing if your input process must reject duplicate JSON keys; the module takes parsed data and cannot detect keys already discarded by a parser. It does not validate source revisions, evidence quality, reviewer decisions, or pooling eligibility. Do not treat the report as de-identification: uncertainty values and undeclared fields may remain in its outputs.
