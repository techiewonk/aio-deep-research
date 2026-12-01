# Bilingual bibliography preview

From the repository root, run:

```sh
node skills/research-bibliography-management/scripts/check-bilingual-bibliography-preview.mjs
```

The checker verifies the SHA-256 of this file before reading the fixture and prints a JSON preview. It takes no arguments and makes no changes. The records below are invented Chinese import examples in a CNKI-style scenario, not a CNKI export or real citations. Their English titles and romanized names are supplied, reviewed fixture values; the checker does not generate or correct them.

Read `reviewedRecords` in import order and each `authors` array in byline order. `nameOrder` describes the order within each displayed name. The first two records contain distinct original-script names both supplied as “Li Ming”. Both records remain in the preview under separate exact identities; the collision is informational. The proposed overwrite targets the first record with the second record's data. Their identities differ, so `overwritePreview.status` is `blocked`, even though a romanized name matches. A successful checker run emits the preview, including that blocked proposal; it does not apply any update or export to a provider.

```json
{
  "schemaVersion": 1,
  "kind": "synthetic-cnki-style-bilingual-import",
  "records": [
    {
      "recordId": "fixture-row-01",
      "identity": "synthetic-work-A",
      "title": { "original": "纸桥的夜间测量", "translation": "Nighttime Measurements of a Paper Bridge" },
      "authors": [
        { "original": "李明", "transliteration": "Li Ming", "nameOrder": "family-given" },
        { "original": "陈岚", "transliteration": "Chen Lan", "nameOrder": "family-given" }
      ]
    },
    {
      "recordId": "fixture-row-02",
      "identity": "synthetic-work-B",
      "title": { "original": "盐纸的折痕图谱", "translation": "An Atlas of Creases in Salt Paper" },
      "authors": [
        { "original": "黎鸣", "transliteration": "Li Ming", "nameOrder": "family-given" },
        { "original": "白桐", "transliteration": "Bai Tong", "nameOrder": "family-given" }
      ]
    },
    {
      "recordId": "fixture-row-03",
      "identity": "synthetic-work-C",
      "title": { "original": "雨后木纹记录", "translation": "A Record of Wood Grain After Rain" },
      "authors": [
        { "original": "周宁", "transliteration": "Zhou Ning", "nameOrder": "family-given" }
      ]
    }
  ],
  "proposedOverwrite": { "targetRecordId": "fixture-row-01", "incomingRecordId": "fixture-row-02" }
}
```
