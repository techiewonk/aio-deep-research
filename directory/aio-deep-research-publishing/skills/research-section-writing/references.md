# research-section-writing references

Worked examples and method guides for the research-section-writing skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="paragraph-clarity-check"></a>

## Paragraph clarity check

Run these checks on every paragraph. Record the paragraph number, each failed check, and the fix.

| Check | Passes when | Typical fix |
|---|---|---|
| One point | The paragraph can be summarized in one sentence without "and also". | Split the paragraph, or cut the secondary point. |
| Point first | The first sentence states that point. | Move the claim to the front; turn the old opening into support. |
| Support matches the point | Every later sentence supports, qualifies, or illustrates the first sentence. | Move off-topic sentences to the paragraph they belong to. |
| Known before new | Each sentence starts from something the reader already has (a term, a result, the previous sentence) and ends with the new information. | Reorder clauses so the new information comes last. |
| Terms stay fixed | A concept keeps one name through the section. | Pick one term and replace the synonyms. |
| Claims are calibrated | Each claim's strength matches its evidence: "shows" for direct evidence, "suggests" for indirect evidence, no hedge stacking such as "may possibly suggest". | Match the verb to the evidence; remove extra hedges; move real uncertainty into a stated limitation. |
| Numbers carry context | Each number has its unit, comparison, and uncertainty where relevant. | Add the baseline, unit, or interval. |
| Link to the next paragraph | The step from this paragraph's point to the next one is obvious or stated. | Add a linking sentence, or reorder paragraphs. |

Two quick whole-section tests:

- **First-sentence skim.** Read only the first sentence of each paragraph. The sequence should read as a summary of the section.
- **Deletion test.** Remove one paragraph at a time. If the section loses nothing, the paragraph is redundant or misplaced.

<a id="section-guide"></a>

## Section guide

Each section answers one reader question. Use the question to decide what belongs in the section and what to move or cut.

### Abstract

**Reader question:** Should I read this paper?

Give, in order: the problem and why it matters (one or two sentences), the gap or limitation in current work, what this paper does, the main result with its key number and comparison, and what the result means. Use the same claim scope as the conclusion. Avoid citations, undefined abbreviations, and results that do not appear in the body.

### Introduction

**Reader question:** What problem is this, why does it matter, and what exactly does this paper contribute?

A common, reliable order is:

1. The problem and its stakes, concretely (a setting, a cost, a failure).
2. What current approaches do and the specific limitation that remains. Name the limitation precisely enough that the reader can see why it is hard.
3. The paper's idea, at the level of insight rather than implementation.
4. The contributions as a short list, each one checkable against a section or result.
5. Optionally, one sentence on how the paper is organized if the venue expects it.

The introduction should let a reader predict the main result before seeing it. Avoid opening with broad statements that apply to any paper in the field.

### Related work

**Reader question:** How does this paper differ from the closest work?

Organize by idea or approach, not by paper. For each group, state what the group achieves, then how this paper differs (in assumption, method, setting, or result). End each group with the difference, not with a summary of the last paper. Include the closest competing work even when the comparison is unflattering; the novelty claim depends on it.

### Method

**Reader question:** What exactly was done, in enough detail to reproduce or critique it?

Start with the setting, inputs, and notation. Then give the approach from overview to detail, so a reader who stops after the first paragraph still knows the idea. Give the reason for each non-obvious design choice. Put full derivations, hyperparameters, and protocols where the venue allows (appendix or supplement) and point to them.

### Experiments or results

**Reader question:** Does the evidence support each contribution?

Start from the questions the experiments answer, one per contribution. For each: the setup (data, baselines, metrics, protocol), the result with uncertainty, and what the result shows. Report comparisons the method was designed to win and the ones it was not, and say which is which. Ablations should test the design choices the method section justified.

### Discussion

**Reader question:** What do the results mean, and where do they stop applying?

Interpret the main results against the question from the introduction. State limitations with their consequence for the claims: which claim they narrow and how. Note alternative explanations that the design did not rule out. Suggest specific next steps that follow from the limitations.

### Conclusion

**Reader question:** What should I remember?

Restate the contribution and the main result at the same scope as the abstract. Do not introduce new results or new claims. One or two sentences on implications are enough.

<a id="section-rewrite-example"></a>

## Worked example: restructuring an introduction

The study, numbers, and citations are fictional and stand in for a verified evidence set.

### Section job

After the introduction, a reader should believe that label noise in crowd-sourced plant photos is the main reason small classifiers fail in the field, and that a cheap agreement filter fixes most of it.

### Before (revision `i1`)

> Plant identification is an important problem with many applications. Deep learning has achieved great success in computer vision. Many datasets exist. Crowd-sourced data is widely used. In this paper, we first collected 40,000 photos, then trained several models, then noticed that accuracy was lower than expected in field tests, and then tried filtering the data. Our method achieves good results.

Paragraph check failures: no single point; point is last ("Our method achieves good results"); the claim is uncalibrated ("good results" has no number or comparison); the chronology describes the work, not the contribution.

### Paragraph plan (revision `i2`)

1. Problem and stakes: small field classifiers misidentify species that matter for invasive-species reporting.
2. Limitation of current practice: crowd-sourced labels are used as ground truth, and their errors concentrate on look-alike species.
3. Idea: keep only photos on which independent labelers agree; disagreement is cheap to measure and flags the look-alike errors.
4. Contributions: an error audit, the filter, and a field test.

### After (revision `i2`)

> Small on-device classifiers misidentify about one in five plants in field tests, and the errors cluster on look-alike species that matter most for invasive-species reports [1].
>
> These classifiers are trained on crowd-sourced photos whose labels are treated as ground truth. In our audit of 2,000 photos, 14% of labels were wrong, and 71% of those errors were confusions between look-alike pairs.
>
> Because independent labelers rarely make the same mistake on the same photo, disagreement is a cheap signal for these errors. Training only on photos with two agreeing labels removes most look-alike errors while keeping 88% of the data.
>
> We contribute (i) an audit of label errors by species pair, (ii) an agreement filter that needs no expert relabeling, and (iii) a field test in which field accuracy rose from 81% to 89% (95% CI 87–91) with the same model.

Each number above comes from the verified results ledger; no claim was strengthened in the rewrite. The first sentences, read in order, summarize the section.
