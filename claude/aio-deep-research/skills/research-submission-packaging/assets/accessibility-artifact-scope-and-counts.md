# Accessibility scope and counts

Review the delivered artifact, not just the authoring source. Keep source findings, rendered or assisted-use observations, and checks that were not run separate. A source check or a receipt is not a conformance or release decision.

## Route by artifact

From the skill directory, use an installed, trusted Node executable to run:

```text
node scripts/check-accessibility-artifact-scope-and-counts.mjs ARTIFACT RETAINED_SHA256 [json|csv]
```

Supply the SHA-256 retained independently when the revision was frozen; do not repin unexpected bytes. The helper reads one local regular file, up to 65,536 bytes, and does not follow symlinks, open links, load images, render pages, or launch a tool. Use it in a trusted local directory without concurrent changes. The final filename extension selects a route, not a verified media type. Exit `0` means the report was produced, even when it contains findings; exit `2` means no report was produced.

| Artifact | Checks and version references | Evidence from the helper |
| --- | --- | --- |
| Markdown (`.md`, `.markdown`) | Markdown Source 1.0 heading sequence and informative image alt presence; WCAG 2.2 §1.1.1 for manual adequacy review | Observes the two source checks on supported input. The rendered alternative remains `not-run`. |
| PDF (`.pdf`) | Tagged structure review against PDF/UA-1; WCAG 2.2 §1.3.2 reading order and §1.1.1 figure alternatives | Lists the work to do, without inspecting PDF structure. All checks remain `not-run`. Use the [PDF review guide](pdf-accessibility-review.md) for an actual review. |
| HTML figure (`.html`, `.htm`) | WCAG 2.2 §4.1.2 control name, role and state; §2.1.1 keyboard tasks; §1.1.1 figure alternatives | Lists the work to do without rendering or testing interaction. All checks remain `not-run`. |
| Unknown | Scope rules 1.0: identify the format, then select safe, appropriate checks | `manualReviewRequired: true`; no automatic accessibility verdict. |

## Export Markdown findings

Markdown Source 1.0 is a small local ruleset, **not** a generic Markdown or WCAG validator. Use it only for simple fixtures in which the ATX headings express the intended hierarchy and every standalone image is known to be informative. It accepts up to 256 lines of UTF-8: blanks, simple ASCII prose, `#` headings, and standalone image lines such as an `![alt]` label immediately followed by `(figure.png)` with a simple local filename. It rejects unsupported syntax instead of guessing. In particular, do not use it on Markdown with fences, inline formatting, decorative images, or embedded HTML. An absent target is `not-applicable`, not a source pass.

The fixture begins with `# Rain diary`, has `### Tuesday` on line 3 under that heading, and an image reference to `rain.png` with empty alternative text on line 6. Run in `csv` mode for the following ordered findings, each with the artifact digest, finding ID and remediation:

| Order | Exact line | Rule | Remediation |
| --- | --- | --- | --- |
| P2 (high) | 6 | `aio-markdown-source@1.0/informative-image-alt` | Provide text conveying the figure's information. |
| P3 (medium) | 3 | `aio-markdown-source@1.0/heading-sequence` | Use the level that represents the declared parent and subsection. |

The export also contains a `manual-not-run` row for WCAG 2.2 §1.1.1. Nonempty alt makes the source presence check pass; it does not answer whether the text conveys the same information. Finding IDs are stable for the same artifact basename, versioned rule, exact line and impact. A moved line or renamed artifact is not automatically matched, and the digest still changes when bytes change. Keep the package scope with the export if basenames repeat.

## Count checks and impacts separately

1. Freeze the plan, baseline and candidate artifacts, and baseline receipts. In [the retest workflow](scoped-accessibility-retest-cases.md), declare each method and exact locator, including the task. For example, `#plot (Enter to open values)` and `#plot (Escape to dismiss values)` are separate checks even at the same selector. Include enough detail in the locator to distinguish separate failures of the same criterion.
2. For a single verified revision, the helper's `mergeFindingEvidence(artifactId, observations)` API groups failures only when the versioned `rule`, exact `locator` and `impact` match. Use a stable artifact ID; each observation also needs `method`, `confidence`, `severity`, and `remediation`. Retain both automated and manual evidence without charging twice for one impact. Priority reflects the highest recorded impact severity (critical P1 through low P4), not confidence. A low-confidence critical report still needs confirmation; it does not become a low-severity report.
3. Use the existing retest checker for coverage and delta. Count `pass` and `fail` as tested; neither `not-run` nor `scan-failed` is tested. A later receipt cannot close a finding unless the changed artifact matches its binding and all relevant checks pass at the exact declared location and task.

In the accounting exercise, revision B has four tested checks out of ten. Two failing receipts (automated and manual) concern the same heading impact, and two describe distinct critical keyboard blockers: **four failed checks, three unique open impacts**. Five checks are `not-run` and one is `scan-failed`; none of those six are passes. Compared with A, the heading is carried, the open-values blocker is introduced after a recorded pass, and the dismiss-values blocker is newly recorded without a prior result. On C, the two heading receipts pass and resolve that one impact. The two blockers remain and the six untested checks still block reconciliation. These are modeled receipt states, not observed HTML, keyboard or scanner results. Four of ten describes review coverage, not how accessible the artifact is.
