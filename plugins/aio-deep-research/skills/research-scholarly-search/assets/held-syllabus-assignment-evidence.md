# Held syllabus assignment evidence

Use the held syllabus sample to distinguish how often a title was assigned from how widely it was assigned across sampled fields. The records and titles are fictional.

## Syllabus interpretation

1. Give `summarizeSyllabi` the declared fields, title IDs and syllabus rows (`id`, `field`, `assigned`). Count each title at most once per syllabus. Report the raw count and each field's `assigned` and `sampled` counts.
2. For each title, calculate `assigned / sampled` in each sampled field, then average those rates with equal field weights. Include sampled fields where the title has zero assignments. Report an unsampled field with a denominator of zero and leave it out of the average. This sample measure is not a provider's teaching score or a population estimate.
3. Count shared assignments separately: a syllabus listing both titles contributes one co-assignment for that pair, not a citation.

The ten-syllabus example has 8 design, 1 history and 1 education syllabus; the declared unsampled field contributes no denominator to the average. Shelf Sign Workbook appears on 5 design syllabi and nowhere else, so its raw count is 5 and its normalized rate is `(5/8 + 0/1 + 0/1) / 3 = 5/24`. Library Corners appears on one syllabus in each sampled field, so its raw count is 3 and its normalized rate is `(1/8 + 1/1 + 1/1) / 3 = 17/24`. The title with the smaller raw count ranks higher under equal field weighting. The two titles share one syllabus.
