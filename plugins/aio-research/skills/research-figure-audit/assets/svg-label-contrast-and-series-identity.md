# Contrast and series identity in a synthetic SVG

Audit these findings separately: **Can I read the label on its actual background?** and **Can I match a trace to its legend entry without relying on hue?** Fixing one does not fix the other.

The fixture uses three synthetic paper-count series. The opaque white panel supplies the background for the `Paper count` label. Its foreground changes from `#aaaaaa` (2.32:1, fail) to `#222222` (15.91:1, pass) against a 4.5:1 threshold; neither change affects the data or line styles. The separate `Review note` sits over a translucent gradient with no specified backing surface. Leave its contrast **not tested** in every variant; do not assume a white canvas or use one gradient stop as the background.

For series identity, A (`#b82020`) and B (`#186d2e`) differ in hue but their relative luminances differ by only 0.000011. A local palette simulation also flagged this pair for reduced deutan separation (OKLab distance 6.3 on a ×100 scale). In the initial export, A and B both use solid strokes, so the line/legend match has no non-color cue for that pair. C already uses a `2 4` dot pattern. In the revised export, B uses `10 5` dashes in both the trace and the key; A remains solid and C remains dotted. The three series now have distinct stroke patterns. The coordinates and palette are unchanged.

| Synthetic export | Flat label | Hue-independent identity | SVG SHA-256 |
| --- | --- | --- | --- |
| Initial | Fail | Fail | `289b721015b01cd1402055f00054e1d9cc0d455a19ccd2ca69554b418049a787` |
| Stroke repair only | Fail | Pass | `764e608fc169cb54c6df07178cb23d358b2849e4ca8bcd1a8cd81a590c75667f` |
| Label repair only | Pass | Fail | `a05911ca2410c7377c5a7ddddbd303858a9f48f4b5fdfef856cc5a69a6913e44` |
| Both repairs | Pass | Pass | `49d8c409481412e4cd47ecd0c3b82e7b6f91550b02ec75f88c1095d86c5640c8` |

In a source checkout, run `node --test test/research-figure-audit/svg-label-contrast-and-series-identity.test.mjs` to generate the four SVGs in memory and replay the observations. Check the emitted digests before comparing results. The test reads the serialized colors, points and stroke patterns. It does not measure glyphs after rendering, test human perception, or check the final placement. On a delivered figure, inspect the placed raster or export at its intended size and record which background actually composites beneath each label.

The interactive figure, tooltip, filter and static-default checks are separate and were not run here.
