# Worked example: reframing a draft around its strongest contribution

The study and numbers are fictional.

## Situation

A draft set out to build a faster sentence-embedding model. Final results:

| Comparison | Result |
|---|---|
| Speed versus the standard model | 1.3× faster |
| Accuracy on short-text benchmarks | Equal within error |
| Accuracy on long documents | 6 points lower |
| Memory use | 4× lower |
| Runs on a phone without a server | Yes; the standard model does not |

The draft's abstract led with speed ("a faster embedding model"), described the project chronologically, and ended with "unfortunately, performance on long documents still lags behind."

## Step 1: candidate contributions

| Candidate | Strongest evidence | Directness |
|---|---|---|
| Faster model | 1.3× speedup | Modest; not the clearest advantage |
| Smaller memory footprint | 4× lower memory | Direct and large |
| On-device embedding without a server | Runs on a phone; standard model does not | Direct, and a new capability |

Headline chosen: **embedding on the device itself, with short-text accuracy equal to the standard model.** Memory is the mechanism; speed is a secondary benefit.

## Step 2: the comparison the paper wins

Short-text retrieval on device, under a 512 MB memory budget. The long-document result is reported with its scope, not hidden.

## Revised abstract (excerpt)

> We present a sentence-embedding model that runs entirely on a phone, using 4× less memory than the standard model while matching its accuracy on short-text retrieval. On long documents, accuracy is 6 points lower, which bounds the model to short-text use. …

## Integrity guard

| Item | Type | After (location) | Consequence stated? |
|---|---|---|---|
| Long-document accuracy 6 points lower | limitation | Abstract scope sentence; Results Table 4; Limitations ¶1 | Yes: restricts the claim to short text |
| An earlier pruning approach failed | failed analysis | Appendix B, as a negative result | Yes: explains a design choice |

No result was dropped, and the headline claim is narrowed to short text because the long-document result would otherwise contradict it.
