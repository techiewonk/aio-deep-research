# Review native BibTeX diagnostics

Frozen packet `F-a46b6c46e970bc48`, group `S-0501b78eef774c29`, criterion `773b57e3f963b26efa62660ba34be51d0f106ba1cd46abe0147d2c732c79b356` only.

**Original:** For a pinned TeX/BibTeX fixture, distinguish wrong backend/style pairing from missing entry; record diagnostic and exact input revisions without silently switching backends.

**Consolidated:** Review recorded logs for two frozen variants of a small TeX/BibTeX fixture: one uses an incompatible configured backend/style pairing and the other has a genuinely undefined citation. Attribute the failures separately and pin input and log digests without changing the backend or claiming a new compile.

## Recorded observations

The fixtures reuse the held synthetic `refs.bib` from the submission-packaging rehearsal (`brokenInputs['refs.bib']`); only `held-key` is present. Each variant selects `\bibliographystyle{fixture}` and uses the same classic BibTeX executable. No biblatex, Biber, or alternate style was invoked to repair the incompatible build.

- **Wrong style format:** Classic BibTeX finds `fixture.bst`, but its bytes are a first-party biblatex `.bbx` style body placed in the `.bst` slot. The recorded parser diagnostic is `"\" can't start a style-file command---line 1 of file fixture.bst`, followed by the `\ProvidesFile{fixture.bbx}` source line. BibTeX exited 1 and produced an empty `.bbl`. The only requested key is present in `refs.bib`; no missing entry was diagnosed. The initial pdfLaTeX pass produced a one-page PDF but is not evidence of a successful bibliography stage. The failed pair was not rebuilt.
- **Missing entry:** The separately frozen variant uses a compatible first-party `.bst` and requests both `held-key` and `ghost-key`. BibTeX opens `refs.bib` and records `Warning--I didn't find a database entry for "ghost-key"`. It exited 0 and emitted `\bibitem{held-key}`, but no `ghost-key`. After two further passes with the same pdfLaTeX settings the held citation resolved and only `ghost-key` remained undefined. An exit of 0 is not proof that every citation resolved.

## Review or recapture

Run from the checkout root. With the three `AIO_BIB_DIAG_*` variables unset, this command reviews the two frozen BibTeX logs, compares raw SHA-256 pins against the fixture inputs and log bytes, and skips native capture. A replay pass does not claim a new compile.

```powershell
node --test test/research-bibliography-management/assets/native-bibliography-diagnostics.test.mjs
```

To explicitly opt into a fresh synthetic capture, set `AIO_BIB_DIAG_PDFLATEX` and `AIO_BIB_DIAG_BIBTEX` to the absolute paths of trusted installed MiKTeX executables and `AIO_BIB_DIAG_SCRATCH` to the absolute path of an existing local disposable scratch directory. Invoke the same checkout command with a trusted Node executable. An invalid setting when opted in, timeout, missing installed dependency, or diagnostic mismatch fails the test. The test does not auto-discover tools or install dependencies. The frozen receipt is not overwritten. Use the frozen receipt for replay of the historical bytes; a recapture need not reproduce time-dependent TeX logs or PDF hashes.

Capture used Windows, `MiKTeX-pdfTeX 4.27 (MiKTeX 26.5 NEXT)` and `MiKTeX-BibTeX 4.2 (MiKTeX 26.5 NEXT)` (processor log: `BibTeX, Version 0.99e`). Fixed child argument lists were:

```text
pdflatex --disable-installer --disable-write18 --dont-parse-first-line -interaction=nonstopmode -halt-on-error --version
bibtex --disable-installer --version
pdflatex --disable-installer --disable-write18 --dont-parse-first-line -interaction=nonstopmode -halt-on-error fixture.tex
bibtex --disable-installer fixture
```

Children run without a shell, with a 30-second timeout each. The only inherited child environment names are `SystemRoot`, `APPDATA`, `LOCALAPPDATA`, `USERPROFILE` and `PROGRAMDATA` if set; `TEMP`, `TMP` and `TMPDIR` point at the fresh scratch root. Builds start in separate empty directories under that root and are removed after capture.

## Frozen capture

`inputs` pins the three exact local source files. `outputs` pins the first TeX pass (`.aux` is itself the input to BibTeX), then the BibTeX outputs, all with SHA-256. `later` pins any subsequent TeX passes in order. Only the complete native `.blg` bytes are embedded, as base64 to preserve CRLF; other outputs are recorded digests and are not replayed. The diagnostic attribution uses the embedded log and pinned source bytes, not a fabricated receipt or a switch of backend. This is a local fixture result, not a ledger decision.

<!-- native-receipt -->
```json
{
  "wrong-style": {
    "backend": "classic BibTeX",
    "diagnosis": "incompatible-style-format",
    "inputs": {
      "fixture.tex": "2ab71b6400cd7804656640a78c32699a04554139406b6fb1539249dc1b7b1419",
      "refs.bib": "e0e196ef30b7eb33725a7ddc2ca912f3da53b7efe4e972407264a02ba5dda559",
      "fixture.bst": "ca5ce5441bb00c89166bdc48f3a37c93bf1063d0bb224de2184dc23d23c308e1"
    },
    "outputs": {
      "fixture.log": "3c87d21a7d1a86194578c9b30be4408596fa3bf2b8fd4b461b6587d8e149aa84",
      "fixture.pdf": "d51e9b1f63349a3221eaf9d9c3e89a40f3d14b236b1f0c5a32565d89fcaebfb0",
      "fixture.aux": "b7c55af85f89499ff9afbdd897bb66f88c7f5ff0c1fc274fa39d42080e947a4e",
      "fixture.blg": "18e6d3467c9414304a3a2840adc33dcaaec464527c5d85a2a29926910a544c05",
      "fixture.bbl": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    },
    "bibtexExit": 1,
    "later": [],
    "blgBase64": "VGhpcyBpcyBCaWJUZVgsIFZlcnNpb24gMC45OWUNCkNhcGFjaXR5OiBtYXhfc3RyaW5ncz0yMDAwMDAsIGhhc2hfc2l6ZT0yMDAwMDAsIGhhc2hfcHJpbWU9MTcwMDAzDQpUaGUgdG9wLWxldmVsIGF1eGlsaWFyeSBmaWxlOiBmaXh0dXJlLmF1eA0KUmVhbGxvY2F0aW5nICduYW1lX29mX2ZpbGUnIChpdGVtIHNpemU6IDEpIHRvIDggaXRlbXMuDQpUaGUgc3R5bGUgZmlsZTogZml4dHVyZS5ic3QNClJlYWxsb2NhdGluZyAnbmFtZV9vZl9maWxlJyAoaXRlbSBzaXplOiAxKSB0byA1IGl0ZW1zLg0KIlwiIGNhbid0IHN0YXJ0IGEgc3R5bGUtZmlsZSBjb21tYW5kLS0tbGluZSAxIG9mIGZpbGUgZml4dHVyZS5ic3QNCiA6IA0KIDogXFByb3ZpZGVzRmlsZXtmaXh0dXJlLmJieH1bRmljdGlvbmFsIHN0eWxlXQ0KKEVycm9yIG1heSBoYXZlIGJlZW4gb24gcHJldmlvdXMgbGluZSkNCllvdSd2ZSB1c2VkIDEgZW50cnksDQogICAgICAgICAgICAwIHdpel9kZWZpbmVkLWZ1bmN0aW9uIGxvY2F0aW9ucywNCiAgICAgICAgICAgIDg1IHN0cmluZ3Mgd2l0aCA1MDAgY2hhcmFjdGVycywNCmFuZCB0aGUgYnVpbHRfaW4gZnVuY3Rpb24tY2FsbCBjb3VudHMsIDAgaW4gYWxsLCBhcmU6DQo9IC0tIDANCj4gLS0gMA0KPCAtLSAwDQorIC0tIDANCi0gLS0gMA0KKiAtLSAwDQo6PSAtLSAwDQphZGQucGVyaW9kJCAtLSAwDQpjYWxsLnR5cGUkIC0tIDANCmNoYW5nZS5jYXNlJCAtLSAwDQpjaHIudG8uaW50JCAtLSAwDQpjaXRlJCAtLSAwDQpkdXBsaWNhdGUkIC0tIDANCmVtcHR5JCAtLSAwDQpmb3JtYXQubmFtZSQgLS0gMA0KaWYkIC0tIDANCmludC50by5jaHIkIC0tIDANCmludC50by5zdHIkIC0tIDANCm1pc3NpbmckIC0tIDANCm5ld2xpbmUkIC0tIDANCm51bS5uYW1lcyQgLS0gMA0KcG9wJCAtLSAwDQpwcmVhbWJsZSQgLS0gMA0KcHVyaWZ5JCAtLSAwDQpxdW90ZSQgLS0gMA0Kc2tpcCQgLS0gMA0Kc3RhY2skIC0tIDANCnN1YnN0cmluZyQgLS0gMA0Kc3dhcCQgLS0gMA0KdGV4dC5sZW5ndGgkIC0tIDANCnRleHQucHJlZml4JCAtLSAwDQp0b3AkIC0tIDANCnR5cGUkIC0tIDANCndhcm5pbmckIC0tIDANCndoaWxlJCAtLSAwDQp3aWR0aCQgLS0gMA0Kd3JpdGUkIC0tIDANCihUaGVyZSB3YXMgMSBlcnJvciBtZXNzYWdlKQ0K"
  },
  "missing-entry": {
    "backend": "classic BibTeX",
    "diagnosis": "missing-entry",
    "inputs": {
      "fixture.tex": "e5563453c925910cfe1e8862bce934ea4a87150fbb2a6580daec82f8e0e6c71b",
      "refs.bib": "e0e196ef30b7eb33725a7ddc2ca912f3da53b7efe4e972407264a02ba5dda559",
      "fixture.bst": "dc94d20d238a57655c717f3004a709b30903b47f78865450202f5f89b2bbcac2"
    },
    "outputs": {
      "fixture.log": "7945561e2cb0fd310d173bfe397ed54f2120014a8007351222857bb1ffc04570",
      "fixture.pdf": "3d821d5ddc4a64aa27594a4c772f759245010fc580322c2f52c67036a290beec",
      "fixture.aux": "bb601b9254991f378c6aabdcf8fd2a59b2a1ffb8248a6c7d8c0359b23ba1512e",
      "fixture.blg": "787ef91516c14344b3593d7191aa4ee9629077c639ea6e9a40b6f80ede452645",
      "fixture.bbl": "ad29f22f1b717e8ba96986dd934925042f57fe13428c0e651bf00857f246d200"
    },
    "bibtexExit": 0,
    "later": [
      {
        "fixture.log": "4853b0659e48884b03e4af4266a93de8990de4b05f1d5979115fb8c72a98ca7d",
        "fixture.pdf": "55acad265f4c5384ac94ace924fa3f992d58d14d0163cd29a81702ad2bffad4a",
        "fixture.aux": "1ab6674fe441622b1587461ce40b9f1fedf1fb1fc4ba55737c939b5e33120ca7"
      },
      {
        "fixture.log": "3e0347b78fb2158cc12c22703bfd167d9f3da6702263a514cbb3b78cfacb5229",
        "fixture.pdf": "fd40f8220fb9ca4378efdcf417582fad03a6c4656511a3f11a08d2d5311fc1f7",
        "fixture.aux": "1ab6674fe441622b1587461ce40b9f1fedf1fb1fc4ba55737c939b5e33120ca7"
      }
    ],
    "blgBase64": "VGhpcyBpcyBCaWJUZVgsIFZlcnNpb24gMC45OWUNCkNhcGFjaXR5OiBtYXhfc3RyaW5ncz0yMDAwMDAsIGhhc2hfc2l6ZT0yMDAwMDAsIGhhc2hfcHJpbWU9MTcwMDAzDQpUaGUgdG9wLWxldmVsIGF1eGlsaWFyeSBmaWxlOiBmaXh0dXJlLmF1eA0KUmVhbGxvY2F0aW5nICduYW1lX29mX2ZpbGUnIChpdGVtIHNpemU6IDEpIHRvIDggaXRlbXMuDQpUaGUgc3R5bGUgZmlsZTogZml4dHVyZS5ic3QNClJlYWxsb2NhdGluZyAnbmFtZV9vZl9maWxlJyAoaXRlbSBzaXplOiAxKSB0byA1IGl0ZW1zLg0KRGF0YWJhc2UgZmlsZSAjMTogcmVmcy5iaWINCldhcm5pbmctLUkgZGlkbid0IGZpbmQgYSBkYXRhYmFzZSBlbnRyeSBmb3IgImdob3N0LWtleSINCllvdSd2ZSB1c2VkIDEgZW50cnksDQogICAgICAgICAgICAxOCB3aXpfZGVmaW5lZC1mdW5jdGlvbiBsb2NhdGlvbnMsDQogICAgICAgICAgICA5NSBzdHJpbmdzIHdpdGggNjA3IGNoYXJhY3RlcnMsDQphbmQgdGhlIGJ1aWx0X2luIGZ1bmN0aW9uLWNhbGwgY291bnRzLCAxMSBpbiBhbGwsIGFyZToNCj0gLS0gMA0KPiAtLSAwDQo8IC0tIDANCisgLS0gMA0KLSAtLSAwDQoqIC0tIDMNCjo9IC0tIDANCmFkZC5wZXJpb2QkIC0tIDANCmNhbGwudHlwZSQgLS0gMQ0KY2hhbmdlLmNhc2UkIC0tIDANCmNoci50by5pbnQkIC0tIDANCmNpdGUkIC0tIDENCmR1cGxpY2F0ZSQgLS0gMA0KZW1wdHkkIC0tIDANCmZvcm1hdC5uYW1lJCAtLSAwDQppZiQgLS0gMA0KaW50LnRvLmNociQgLS0gMA0KaW50LnRvLnN0ciQgLS0gMA0KbWlzc2luZyQgLS0gMA0KbmV3bGluZSQgLS0gMw0KbnVtLm5hbWVzJCAtLSAwDQpwb3AkIC0tIDANCnByZWFtYmxlJCAtLSAwDQpwdXJpZnkkIC0tIDANCnF1b3RlJCAtLSAwDQpza2lwJCAtLSAwDQpzdGFjayQgLS0gMA0Kc3Vic3RyaW5nJCAtLSAwDQpzd2FwJCAtLSAwDQp0ZXh0Lmxlbmd0aCQgLS0gMA0KdGV4dC5wcmVmaXgkIC0tIDANCnRvcCQgLS0gMA0KdHlwZSQgLS0gMA0Kd2FybmluZyQgLS0gMA0Kd2hpbGUkIC0tIDANCndpZHRoJCAtLSAwDQp3cml0ZSQgLS0gMw0KKFRoZXJlIHdhcyAxIHdhcm5pbmcpDQo="
  }
}
```
