# Two-tone signal proof

The reference has peaks at **5 Hz (1 a.u.)** and **12 Hz (0.5 a.u.)**. Its time and frequency panels use the same 64 samples from **[2, 3) seconds**. A stale time panel labeled **[3, 4) seconds** is rejected even though its trace has identical screen coordinates and the frequency panel is unchanged.

## Reproduce the reference

1. Use absolute sample indices `i = 128, …, 191`, sampled at **64 Hz**. The interval is `[128, 192)` in sample indices; plot each sample at `i / 64` seconds. The first and last observed times are `2` and `2.984375` seconds. There is no sample at `3` seconds.
2. Let `n = i − 128`. The two tones have zero phase at `n = 0`. Store each row by its sample index, with integer `amplitudeNano = round(10^9 × (sin(2π × 5n/64) + 0.5 × sin(2π × 12n/64)))`. Divide by `10^9` for amplitude in arbitrary units. The time trace connects these samples; the connecting segments are guides, not additional observations.
3. Use all 64 rows in order with a **rectangular window** (every weight is 1), no zero padding and no detrending. Compute the 64-point DFT using phase `−2πkn/64`. Display bins `k = 0, …, 32` at `k × 64/64` Hz. Convert each complex magnitude to a one-sided amplitude by dividing by 64 and doubling only the interior bins. Treat the two interior local maxima above 0.25 a.u. as the peaks for this fixture. Check the two stated amplitudes and the zero amplitudes of the remaining bins to within `10⁻⁸` a.u.

| Sample index | Time (s) | Amplitude (a.u.) |
| ---: | ---: | ---: |
| 128 | 2 | 0 |
| 129 | 2.015625 | 0.933336503 |
| 130 | 2.03125 | 1.185023003 |
| 131 | 2.046875 | 0.803843010 |
| 191 | 2.984375 | −0.933336503 |

Verify each panel against the ledger digest and the ordered sample IDs, not just the sample count. Check time coordinates and amplitudes against every row, and frequency coordinates and amplitudes against all 33 bins derived from those rows. Print the source interval on **both** panels even though the frequency panel's horizontal axis is in Hz. Keep time (s) and frequency (Hz) on separate, labeled axes.

## Replay the stale interval

Leave the frequency panel untouched. In the time panel, shift the displayed interval and each plotted timestamp forward by 1 second, without changing the referenced ledger, sample IDs, or amplitudes. The time exercise should report `stale-interval` only: its interval differs from the ledger, and each displayed timestamp differs from `i / 64`. Checking only line shape, the peak labels, or the digest attached to the panel would miss this defect.

| Variant | Time panel | Frequency panel's source interval | Audit result |
| --- | --- | --- | --- |
| Reference | `[2, 3) s` | `[2, 3) s` | No findings |
| Stale time interval | `[3, 4) s` | `[2, 3) s` | `stale-interval` only |

## Local render measurement

An opt-in Windows run used preinstalled Chrome 158.0.8127.88, with a fresh disposable profile per variant and self-contained `data:` pages. The measured viewport was 778 × 646 CSS pixels at device scale 1. In both renders, the time and frequency panels occupied `(16, 67, 736, 285)` and `(16, 285, 736, 503)`, respectively, as left, top, right, bottom. All 64 time vertices and the two peak strokes hit their expected marks. The first and last time vertices were `(90, 168)` and approximately `(680.625, 203.467)`; the peak tips were `(183.75, 339)` and `(315, 393)`. The 33 frequency marks and the time trace matched the ledger-derived geometry, with the stale time coordinates measured against the translated axis. Both peak tables fit inside the viewport. An initial top tick overlapped the time panel's amplitude label; after moving the unit labels into the panel headers, the final label bounds did not overlap or clip.

| Exact fixture bytes | SHA-256 |
| --- | --- |
| Sample ledger JSON | `ae81261d13c3e8ebe040acc4744acec3ef09fb5df673094264ec6fbb6367b01c` |
| Reference panel-data JSON | `75c417957d46a4c32b422cb3898aeec4e1a99b36b487e4e15d906284d7d1af4b` |
| Stale panel-data JSON | `225a7ded998ac23af230ae16e5c865dc8871f97bc72d96bc9dd037fea0e67e3c` |
| Reference HTML | `66c065e01837565e6bd6c057541aca3966473265f5cd010f1b9f0073f6768d13` |
| Stale HTML | `6e268f8c331e82c0651a93f21dd8567c1aeeb6c24186ecd284a0e3a32d0aced7` |

The pins cover UTF-8 bytes (compact JSON in fixture key order), not screenshots. Without opting into a trusted local browser and disposable profile, only the data and byte checks run; mark the render **not tested**. These results are for one synthetic signal and one browser size. They do not establish a spectrogram method, validate spectral inference or real data, or substitute for an accessibility or final-placement review.
