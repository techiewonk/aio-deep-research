# Localized copyedit diagnostics

Keep the source frozen. Separate proposed wording from the decision to apply it, and record the basis where a change could alter meaning. The synthetic cases below use zero-based, half-open UTF-8 byte ranges on the decoded `source` string. Its SHA-256 includes the final LF. The JSON escapes inside `source` represent the actual passage bytes, not extra characters in the manuscript.

- **Consolidation:** Replace the two generic sentences and the opening of the specific sentence with one draft-supported statement. Leave the qualification and citation in place. The declined edit identifies the exact qualification and why it cannot be dropped. Use the draft excerpt as the basis for this example, not as independent evidence that the result is true.
- **Chinese wayfinding:** Replace the vague opening with a roadmap that names the two sections already in the draft. Preserve the bilingual glossary expression, equation reference, label definition, and source key at the specified source locations.
- **Bilingual proofreading:** Keep the spelling correction separate from the misleading substitution. The source defines `残差` (residual); `残渣` means residue and is misleading here. Record local suggestions without applying them or changing `4 mV`.
- **Typesetting review:** Report spelling, acronym consistency, and the supplied TeX warning as separate issues. The warning identifies a source location to inspect; it is not a local rendering result. With no render, mark overflow **unverified**, not confirmed or resolved.

For a candidate, use the [located copyedit review](located-copyedit-review.md) worklist and run its verifier once for each protected span. For diagnosis only, mark suggestions `pending` and use an exact copy of the source as the candidate. `author-decisions-pending` is expected; a span mismatch or any unapproved candidate change is a separate failure. The verifier checks the declared byte ranges and candidate, not whether the suggested term is correct or whether a box overflows. The suggested action for a warning is inspection, not a source replacement.

```json
{
  "consolidation": {
    "source": "Résumé\nThe revised schedule made a difference. The change was noticeable. The pilot log showed a shorter setup time only for trained operators [@local:pilot].\n",
    "sourceSha256": "3eafb1ec32aec590b9a2dfbda22292d957f089a13c1c1abeaf963e4f31ba59a3",
    "basis": {
      "start": 76,
      "end": 160,
      "before": "The pilot log showed a shorter setup time only for trained operators [@local:pilot]."
    },
    "edits": [
      {
        "id": "consolidate",
        "start": 9,
        "end": 117,
        "before": "The revised schedule made a difference. The change was noticeable. The pilot log showed a shorter setup time",
        "after": "The pilot log recorded a shorter setup time",
        "decision": "approved"
      },
      {
        "id": "drop-qualification",
        "start": 117,
        "end": 144,
        "before": " only for trained operators",
        "after": "",
        "decision": "declined",
        "reason": "The draft supports the result only for trained operators; deletion broadens the population."
      }
    ]
  },
  "wayfinding": {
    "source": "结果\n下面说说这件事。\n### 误差汇总\n稳态误差（steady-state error）列于表中。\n### 计算方法\n计算见式 \\eqref{eq:steady} [@local:bench]。\n\\begin{equation}\ne = y - r\n\\label{eq:steady}\n\\end{equation}\n",
    "sourceSha256": "6d71a3d4b3991221ada8e88edf4f2ca473fe84a2225698676577eafced59c6cd",
    "edit": {
      "id": "section-roadmap",
      "start": 7,
      "end": 31,
      "before": "下面说说这件事。",
      "after": "本节先汇总误差，再说明计算方法。",
      "decision": "approved"
    },
    "protected": [
      {
        "start": 49,
        "end": 85,
        "before": "稳态误差（steady-state error）"
      },
      {
        "start": 131,
        "end": 148,
        "before": "\\eqref{eq:steady}"
      },
      {
        "start": 149,
        "end": 163,
        "before": "[@local:bench]"
      },
      {
        "start": 194,
        "end": 211,
        "before": "\\label{eq:steady}"
      }
    ]
  },
  "bilingual": {
    "source": "校对\nThe sensor recored the reading. 残差是观测值减去预测值；本次残渣为 4 mV [@local:bench]。\n",
    "sourceSha256": "859b4efd64a2b51ce2b6029730058c45a899cbe6fa7f1b32bf211d3725711f3d",
    "diagnostics": [
      {
        "id": "spelling",
        "start": 18,
        "end": 25,
        "before": "recored",
        "after": "recorded"
      },
      {
        "id": "misleading-substitution",
        "start": 81,
        "end": 87,
        "before": "残渣",
        "after": "残差"
      }
    ],
    "protected": {
      "start": 91,
      "end": 95,
      "before": "4 mV"
    }
  },
  "typesetting": {
    "source": "Résumé\nBench timing index (BTI) summarizes each run.\nThe diffrence was logged beside the bench timing index (BIT).\n\\texttt{SAMPLE-RUN-WITH-A-LONG-LABEL}\n",
    "sourceSha256": "d05ff25fcb1c33de13cde80b24b8100cba692337179b77c9a872e6c90124fbf7",
    "render": "not-run",
    "diagnostics": [
      {
        "id": "spelling",
        "start": 59,
        "end": 68,
        "before": "diffrence",
        "after": "difference"
      },
      {
        "id": "acronym-consistency",
        "start": 111,
        "end": 114,
        "before": "BIT",
        "after": "BTI"
      },
      {
        "id": "overfull-box",
        "start": 117,
        "end": 154,
        "before": "\\texttt{SAMPLE-RUN-WITH-A-LONG-LABEL}",
        "suppliedWarning": "Overfull \\hbox (12.0pt too wide) in paragraph at lines 4--4",
        "status": "unverified"
      }
    ]
  }
}
```
