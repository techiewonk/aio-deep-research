# Pin an actual local PDF at intake

Run `node --test test/research-intake/native-local-pdf-intake.test.mjs` from the source checkout with `AIO_TEST_PDFINFO` set to the absolute path of a trusted installed `pdfinfo` and `AIO_TEST_PDF_SCRATCH` set to an existing disposable directory. No test runs without those selections.

The fixture generates a valid one-page PDF, pins its exact local bytes, and passes its identity to the [intake handoff helper](../scripts/plan-intake-handoff.mjs). The helper keeps the PDF held without text extraction, the draft content missing, the video transcript unresolved, and the supplied repository revision uninspected. The original bytes remain unchanged. This is a local identity and status check, not a provider, repository, or text-extraction replay.
