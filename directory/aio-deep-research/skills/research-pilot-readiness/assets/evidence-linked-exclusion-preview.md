# Evidence-linked exclusion preview

## Detached correction and rejection

The proposal excludes `sheet-a`, but `notes-v1#/rows/0` says its edition belongs in the fixture. Show `true → false` alongside that source and the exact inventory field. The correction targets `sheet-b`, whose source note supports exclusion. It changes a detached preview only. Rejecting the preview returns the original inventory JSON and its SHA-256; no canonical write or apply action exists. A stale base, note for a different row, or unsupported correction fails the check.

Pin the exact inventory and notes JSON separately, bind the notes to the inventory revision, and require the request’s base digest. The original suggestion against `sheet-a` points to `inventory-v1#/rows/0/included` and retains the contradictory note, note digest and reason. For the correction, `notes-v1#/rows/1` supports changing only `sheet-b` to excluded; `sheet-a` stays included. Pin the resulting preview separately. With no correction, there is no preview; do not let the unsupported original suggestion become the correction. Rejection retains no preview and returns the original JSON bytes and digest, not a reconstruction.
