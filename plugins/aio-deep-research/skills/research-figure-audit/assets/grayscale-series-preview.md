# Synthetic final-size grayscale series preview

Two synthetic series have different colors but identical grayscale line and legend styles. Changing series B from solid to dashed makes both strokes identifiable by style, without changing the canvas size, data paths, colors, or legend layout.

From the repository root, run the fixed fixture with Node.js (no extra dependencies):

```sh
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs
```

The checker draws both versions at **600 × 360 px**, sized for **2 × 1.2 in at 300 pixels/in**. It draws directly into an 8-bit RGB pixel buffer with no antialiasing or resizing, then projects every pixel with `round(0.2126 × R + 0.7152 × G + 0.0722 × B)` on the encoded channels. This is a Rec. 709 luma-weighted grayscale proxy, not linear-light luminance, a print proof, or a simulation of specific color vision deficiencies.

Both original 6 px strokes are solid. In the RGB baseline, the red and blue strokes differ in all sampled columns. In grayscale, both inks become exactly 64 out of 255, and the two legend swatches match pixel-for-pixel. The curves have different shapes, but with identical swatches the grayscale baseline provides no way to map either curve to its legend label. In the revision, B uses a repeating 16-column ink / 12-column gap pattern in the plot and the legend; A remains solid. The checker compares pixel values at corresponding horizontal offsets along each stroke's centerline:

| Location | Columns per series | Baseline RGB differences | Baseline grayscale differences | Revised grayscale differences |
| --- | ---: | ---: | ---: | ---: |
| Plot trace | 464 | 464 | 0 | 192 |
| Legend swatch | 156 | 156 | 0 | 60 |

Swapping the colors of A and B leaves the revised grayscale raster byte-identical. The report gives SHA-256 digests of the complete raster files (header plus pixels); the focused test pins all four digests and checks sample pixels in the emitted files.

To inspect the images, save the binary output with a binary-safe shell and open the PPM/PGM files with a compatible local viewer. Use the original pixel grid, or place both grayscale images at the declared physical size for a print comparison; the files encode pixel dimensions but no physical DPI.

```sh
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs --raster baseline-rgb > baseline.ppm
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs --raster baseline-gray > baseline.pgm
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs --raster revised-gray > revised.pgm
```

A result of `synthetic-projection-demonstrated` applies only to this fixture and projection. Manual visual review of a figure in its final publication placement is `not-tested`. For an actual export, review the exact placed proof at its intended size and check whether readers can match each line to its label without color. Retest after any change to scaling, rasterization, print settings, or the artwork. Use separate checks for specific color vision deficiencies and other accessibility requirements.
