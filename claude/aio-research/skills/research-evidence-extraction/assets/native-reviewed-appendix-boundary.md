# Check a reviewed PDF appendix boundary

From the source checkout, select a trusted, locally installed `pdftotext` by its absolute path in `AIO_TEST_PDFTOTEXT`, then run `node --test test/research-evidence-extraction/native-reviewed-appendix-boundary.test.mjs`. Without the explicit tool selection the check is skipped.

The replay uses a generated three-page PDF: an inline mention of references, a page without native text, and a reviewed appendix heading. It pins the exact input bytes and uses the [held coverage helper](../scripts/check-revision-pinned-evidence-receipts.mjs) to keep the unextractable page unavailable and the appendix excluded. It preserves missing, denied, and abstract-only records. A changed source digest quarantines old notes instead of reusing them.

The source bytes are unchanged, and no network or OCR runs. No native text does not establish that a page is visually blank; this fixture checks only the declared cutoff and extracted text.
