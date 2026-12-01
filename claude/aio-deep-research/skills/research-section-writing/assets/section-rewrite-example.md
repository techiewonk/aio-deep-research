# Worked example: restructuring an introduction

The study, numbers, and citations are fictional and stand in for a verified evidence set.

## Section job

After the introduction, a reader should believe that label noise in crowd-sourced plant photos is the main reason small classifiers fail in the field, and that a cheap agreement filter fixes most of it.

## Before (revision `i1`)

> Plant identification is an important problem with many applications. Deep learning has achieved great success in computer vision. Many datasets exist. Crowd-sourced data is widely used. In this paper, we first collected 40,000 photos, then trained several models, then noticed that accuracy was lower than expected in field tests, and then tried filtering the data. Our method achieves good results.

Paragraph check failures: no single point; point is last ("Our method achieves good results"); the claim is uncalibrated ("good results" has no number or comparison); the chronology describes the work, not the contribution.

## Paragraph plan (revision `i2`)

1. Problem and stakes: small field classifiers misidentify species that matter for invasive-species reporting.
2. Limitation of current practice: crowd-sourced labels are used as ground truth, and their errors concentrate on look-alike species.
3. Idea: keep only photos on which independent labelers agree; disagreement is cheap to measure and flags the look-alike errors.
4. Contributions: an error audit, the filter, and a field test.

## After (revision `i2`)

> Small on-device classifiers misidentify about one in five plants in field tests, and the errors cluster on look-alike species that matter most for invasive-species reports [1].
>
> These classifiers are trained on crowd-sourced photos whose labels are treated as ground truth. In our audit of 2,000 photos, 14% of labels were wrong, and 71% of those errors were confusions between look-alike pairs.
>
> Because independent labelers rarely make the same mistake on the same photo, disagreement is a cheap signal for these errors. Training only on photos with two agreeing labels removes most look-alike errors while keeping 88% of the data.
>
> We contribute (i) an audit of label errors by species pair, (ii) an agreement filter that needs no expert relabeling, and (iii) a field test in which field accuracy rose from 81% to 89% (95% CI 87–91) with the same model.

Each number above comes from the verified results ledger; no claim was strengthened in the rewrite. The first sentences, read in order, summarize the section.
