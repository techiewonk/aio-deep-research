# Synthetic plot thresholds and set accounting

These fixtures exercise export provenance and arithmetic, not scientific significance or biological interpretation. Each fenced input has a separate SHA-256 pin in the local checker. The checker normalizes checkout line endings; tokens inside each block are canonical and whitespace is significant.

## Effect versus significance

Both exports use `effect` for x and `-log10(adjusted)` for y. A mark passes the declared cutoffs only if `abs(effect) >= 1.5` and `adjusted <= 0.01` (inclusive). An adjusted zero passes the significance cutoff and is plotted at `1e-5` for the axis transform only; an adjusted `NA` has no mark or label and is listed as omitted. Do not fall back to `raw`, and do not omit a row just because `raw` is `NA`. The inputs are restricted to toy decade values and are not a general numeric interchange format.

`Twin` labels start at the same offset from neighboring marks, so their text would overlap. The export separates them, prints their stable IDs, and attaches each leader to its own mark. Circles pass both cutoffs; squares do not. The ledger and exact test rows are the tabular counterpart to the static grayscale proof.

```threshold-label-ledger
id,label,effect,raw,adjusted
f01,Twin,1.5,0.1,0.01
f02,Twin,1.7,0.1,0.01
f03,-,-2.0,0.001,0.1
f04,-,-1.5,0.1,0
f05,-,2.0,0.001,NA
f06,-,1.0,NA,0.001
```

```threshold-export-ledger
id,label,effect,raw,adjusted
f11,Twin,-1.5,0.1,0.01
f12,Twin,-1.7,0.1,0.01
f13,-,2.0,0.0001,0.1
f14,-,1.5,NA,0
f15,-,-2.0,0,NA
f16,-,-1.0,0.001,0.001
```

## Exclusive set intersections

Deduplicate membership within each named set. Emit all seven nonempty membership patterns in fixed bit-mask order, including zero-count cells. A display filter keeps cells with at least two items; it does not change source totals or turn a hidden member into a different pattern.

```exclusive-membership-ledger
set,item
A,a1
A,a1
A,ab1
A,ab2
A,abc
B,b1
B,ab1
B,ab1
B,ab2
B,bc1
B,abc
C,c1
C,c2
C,bc1
C,abc
C,abc
```

## Parent shares

Shares use the sum of the immediate child counts as the denominator. Reconcile the declared parent count before returning any shares. No interactive taxonomy view is supplied or tested.

```parent-count-ledger
category,count
Parent,10
One,2
Two,3
Three,5
```

## Reproduce

Run `node --test test/research-figure-audit/scripts/check-plot-threshold-and-set-accounting.test.mjs`. For the independent raster and exported-text checks, also set `PLOT_ACCOUNTING_PDFTOPPM` and `PLOT_ACCOUNTING_PDFTOTEXT` to explicitly selected trusted absolute paths to installed Poppler executables. With neither set, the raster and text tests skip; a partial configuration is an error. The tests send only locally generated, bounded PDFs to these tools, never external or upstream content.
