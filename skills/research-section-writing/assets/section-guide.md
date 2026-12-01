# Section guide

Each section answers one reader question. Use the question to decide what belongs in the section and what to move or cut.

## Abstract

**Reader question:** Should I read this paper?

Give, in order: the problem and why it matters (one or two sentences), the gap or limitation in current work, what this paper does, the main result with its key number and comparison, and what the result means. Use the same claim scope as the conclusion. Avoid citations, undefined abbreviations, and results that do not appear in the body.

## Introduction

**Reader question:** What problem is this, why does it matter, and what exactly does this paper contribute?

A common, reliable order is:

1. The problem and its stakes, concretely (a setting, a cost, a failure).
2. What current approaches do and the specific limitation that remains. Name the limitation precisely enough that the reader can see why it is hard.
3. The paper's idea, at the level of insight rather than implementation.
4. The contributions as a short list, each one checkable against a section or result.
5. Optionally, one sentence on how the paper is organized if the venue expects it.

The introduction should let a reader predict the main result before seeing it. Avoid opening with broad statements that apply to any paper in the field.

## Related work

**Reader question:** How does this paper differ from the closest work?

Organize by idea or approach, not by paper. For each group, state what the group achieves, then how this paper differs (in assumption, method, setting, or result). End each group with the difference, not with a summary of the last paper. Include the closest competing work even when the comparison is unflattering; the novelty claim depends on it.

## Method

**Reader question:** What exactly was done, in enough detail to reproduce or critique it?

Start with the setting, inputs, and notation. Then give the approach from overview to detail, so a reader who stops after the first paragraph still knows the idea. Give the reason for each non-obvious design choice. Put full derivations, hyperparameters, and protocols where the venue allows (appendix or supplement) and point to them.

## Experiments or results

**Reader question:** Does the evidence support each contribution?

Start from the questions the experiments answer, one per contribution. For each: the setup (data, baselines, metrics, protocol), the result with uncertainty, and what the result shows. Report comparisons the method was designed to win and the ones it was not, and say which is which. Ablations should test the design choices the method section justified.

## Discussion

**Reader question:** What do the results mean, and where do they stop applying?

Interpret the main results against the question from the introduction. State limitations with their consequence for the claims: which claim they narrow and how. Note alternative explanations that the design did not rule out. Suggest specific next steps that follow from the limitations.

## Conclusion

**Reader question:** What should I remember?

Restate the contribution and the main result at the same scope as the abstract. Do not introduce new results or new claims. One or two sentences on implications are enough.
