# Paired uncertainty and search integrity

Run the shared fictional cart-sorting fixture from the checkout root:

```sh
node --test test/research-sensitivity-analysis/paired-uncertainty-and-search-integrity.test.mjs
```

The fixture exercises the same skill's [joint sensitivity receipt](joint-sensitivity-envelope-and-experiment-gates.md#joint-sensitivity-receipt) and extends it with a decision-loss comparison and a specification-search audit. The two audit outputs answer different questions: the roster shows which runs were recorded; the known-null replay shows what the declared two-branch rule does under a toy null. Neither changes the registered result.

## Paired input uncertainty and measurement priority

Use the existing four-cell design and its design digest. With cells `(-1,-1), (-1,1), (1,-1), (1,1)`, masses `[480,20,20,480]` represent positively correlated inputs with balanced marginals. The independence comparison changes only the masses to `[250,250,250,250]`. The existing nominal response gives paired 5th–95th quantiles `[2,4]`, versus `[-4,4]` under independence. The balanced factorial interaction variance component is `9`; that is not an attribution under the coupled law. The digest pins design settings, not responses or their provenance.

For the decision extension, use two declared response models: nominal `4x + y + 3xy` and alternate `x + 4y + 3xy`. One-axis contrasts through `(0,0)` give nominal slopes `4` and `1`. They predict `5` at `(1,1)` if combined additively, missing the paired response `8`. The factorial contrast recovers the known interaction coefficient `3`.

Predict whether the response is nonnegative. With symmetric error loss, take the more probable outcome in each measured group; a tie gives the same loss for either action. Rank exact, equally costly measurements by the reduction in expected decision errors. Under the paired law the unmeasured error mass is `500/1000` in both scenarios. In the nominal model, observing `x` reduces it by `500/1000` and observing `y` by `460/1000`; the alternate reverses this order. Both ranks therefore span `1–2`. Take a unique first choice shared by all scenarios; if ranks reverse or tie, measure both. These ranges describe only the declared scenarios, not the probability of a rank. The quantiles describe the modeled output distribution, not a confidence interval.

## Specification search and stopping

The frozen roster has six eligible paths, including the registered primary. Four supplied runs leave `window-b` and `window-e` missing. List them by ID and withhold the audit verdict; keep the registered estimate `0` and decision `do-not-reject` separate. The checker uses the existing multiverse ledger to validate present runs, but uses the full eligible roster to detect missing runs. A recorded failure is distinct from an omission and also withholds the verdict. Even a complete supplied roster does not establish that all eligible choices were declared or that the record was registered on time.

The separate known-null exercise uses seed `202701` and `1024` modeled replicates. Each branch has 40 equiprobable signed scores, and a two-sided tail tick of `21 - abs(score)` in twentieths. The predetermined rule checks `first-look` against tick `1` (`0.05`); only if that branch does not reject does it check `fallback` at the same threshold. The trace records both branch slots, marking an unreached fallback rather than reporting its hidden draw. It keeps the first-look estimate and decision even when the fallback rejects. On the exact grid of `1600` independent pairs, the fixed first look rejects `80` times (`0.05`); replaying the stopping rule gives `156` (`0.0975`). The seeded counts are separate from this exact, selection-adjusted null benchmark. Neither calibrates the incomplete six-path roster or establishes a result for real data.
