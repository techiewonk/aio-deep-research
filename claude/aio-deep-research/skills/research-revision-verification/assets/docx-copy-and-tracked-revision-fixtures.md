# Inspect bounded DOCX copies and revision projections

These fictional checks inspect stored packages and held text. Keep their input dialects separate. Neither runs an Office editor, proves native acceptance or rejection, verifies rendering, or authorizes changes or delivery.

## Exact paragraph copy and independent CSV

The fixture creates a small DOCX (stored ZIP with WordprocessingML parts) in memory. Pin the original bytes; open a distinct copy, replace one declared-in-scope plain paragraph and repackage it. `reviewDocxCopy` rereads both archives, compares every part against the original plus exactly that replacement, and records diagnostic observations. The ZIP and XML helpers support this fixed fixture only, not arbitrary Office files. The edit scope is a synthetic input, not proof of permission to edit a real document.

The clean copy retains insertion `11`, deletion `12`, outline level `1` (second-level heading), comment entry and anchors `8`, and chart relationship `rId2` with its target part. The seeded variants separately drop the comment range end, delete tracked change `12`, duplicate the edited paragraph, remove the outline level, and remove the chart target. Each fails. The tests recheck the original digest and paragraph after every edit and corruption seed. They inspect DOCX package structure only; no Office application or renderer was used. The separate CSV row check can pass while the DOCX copy fails, and CSV bytes cannot satisfy the DOCX check.

## Tracked and inferred projections

Inspect the stored DOCX archive, keep explicit WordprocessingML revision IDs and author strings as recorded metadata, and project accepted and rejected text independently against expected digests. Compare the reported number with the accepted paragraph and check whether the promised sentence appears. If the candidate has no revisions, compare aligned paragraphs to the pinned baseline and mark authors `unknown`. The baseline in that case is a stand-in for the rejected projection, not a native reject operation.

## Tracked copy scope and protected anchors

Pass separate original and candidate byte pins to `copyReview`. Use the bounded stored-DOCX dialect of the kite fixture, not the DOCX/CSV helper above. On a separate DOCX copy, allow one exact plain-text paragraph replacement and compare every other package part and the remaining document bytes. Record tracked IDs, outline levels, comment anchors and chart links separately. Drop an unrelated tracked wrapper or break a protected anchor to verify rejection. Check the original bytes again after inspecting the copies.
