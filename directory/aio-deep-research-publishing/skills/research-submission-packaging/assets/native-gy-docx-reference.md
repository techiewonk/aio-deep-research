# Keep a format-specific missing reference open

From the source checkout, set `AIO_GY_DOCX_REFERENCE=1` and select absolute paths to a trusted installed Pandoc binary (`AIO_GY_DOCX_PANDOC`), `pdftotext` (`AIO_GY_DOCX_PDFTOTEXT`), `pdflatex` (`AIO_GY_DOCX_PDFLATEX`), and an existing disposable scratch directory (`AIO_GY_DOCX_SCRATCH`). Run `node --test test/research-submission-packaging/native-gy-docx-reference.test.mjs`.

The replay builds actual HTML, PDF and DOCX from a fixed fictional source and compares a clean DOCX with a candidate whose input omits one reference definition but retains its marker. HTML resolves the anchor, the PDF text has the numbered reference and definition, and the control DOCX retains the footnote. The seeded DOCX remains open on native read-back. The test reports exact output digests and their separate verdicts. The synthetic inputs are local, with no shell escape, downloads or external publication.
