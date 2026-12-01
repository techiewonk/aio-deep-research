# Ordination and distance lineage

Join sample and observation metadata by unique ID, not row order or coincident coordinates. Reject unresolved or duplicate keys, and preserve keys, group and dependence labels, metric and embedding definition in exported points. Repeated measurements are not freely exchangeable across blocks or locations. These are descriptive fictional examples; neither runs a permutation test or supports a causal conclusion.

## Paired inventory snapshots

The ordered pairs are snapshots of counts in two categories of classroom supplies. For category-one fraction `p`, report Shannon entropy of `(p, 1−p)` using natural logs and omitting zero terms. Equal counts have entropy `ln(2)`; a single occupied category has entropy zero. Use Euclidean distance on the two proportions, giving `sqrt(2) × |p−q|`. A signed, centered coordinate `sqrt(2) × (p−mean(p))` reproduces every distance in this special two-category case. The identical snapshots `s1` and `s3` have distance zero. Snapshots `s2` and `s8` are distance `sqrt(2)` apart.

Groups have identical centroids but mean distances to their own centroids of `0` and `3 sqrt(2)/8`. Report the dispersion difference descriptively; it is not a test of group separation. A within-pair scheme is only a candidate if exchangeability is justified.

## Repeated location visits

Two toy count categories are recorded per location visit. Bray–Curtis distance between `A1` and `B1` is `0.6`, and Gini–Simpson diversity for `A1` is `0.32`. For this equal-total two-category construction, the centered one-dimensional coordinates recover every distance. Keep sample, location and visit keys. No substitute permutation scheme is assumed.
