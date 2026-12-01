# Check held patent lifecycle links

Use [`crosswalkHeldLifecycle`](../scripts/check-held-patent-lifecycle.mjs) on an already reviewed, decoded local worklist. Preserve the exact bytes and revision of the worklist separately so the returned JSON Pointer locators can be resolved against the same record order.

Supply a `records` array of 1–128 rows. Each row has a unique local `id`, a string `number` and one `kind`: `patent-application`, `patent-publication`, `patent-grant` or `trademark`. Supply `publicationId` only on an application with evidence for its publication link, and `grantId` only on a publication with evidence for its grant link. References must identify held records of the expected kind. Missing links stay missing, even when numbers match. Invalid fields, duplicate IDs and dangling or wrong-kind references throw instead of producing a partial result.

The result retains the records and lists each explicit typed link alongside its source-field locator. It neither queries a registry nor verifies legal status, ownership, completeness or the truth of supplied evidence. Run `node --test test/research-bibliography-management/scripts/check-held-patent-lifecycle.test.mjs` from a source checkout to replay the synthetic worklist.
