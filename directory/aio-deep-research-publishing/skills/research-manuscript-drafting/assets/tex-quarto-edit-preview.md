# TeX prose into a Quarto draft

This synthetic example uses two representations of one frozen revision, a TeX prose revision, and a Quarto working draft. The test declares paragraph correspondences explicitly. It does not infer that TeX commands or layout have Quarto equivalents.

- **Recording:** carry the selected TeX edit into the Quarto prose, using the declared wording for `\emph{...}` and Markdown emphasis.
- **Coverage:** both revisions changed the same paragraph. Report the overlap and leave the TeX wording out of the preview. The Quarto wording is retained explicitly, not chosen by an automatic merge.
- **Print layout:** the TeX-only paragraph has no declared Quarto destination. Report it as unmatched; do not insert it.
- **Live chunk:** keep the edited Quarto fence, options, and body byte-for-byte. No TeX or Quarto is rendered or executed. The preview is separate from all inputs and nothing is synchronized.

## Frozen TeX

~~~~tex
\begin{document}

We recorded the tiles in \emph{tray order}.

The inventory covers the east shelf.

The print layout includes a spacer page.

\end{document}
~~~~

## Edited TeX

~~~~tex
\begin{document}

We recorded the tiles in \emph{label order}.

The inventory covers the east and north shelves.

The print layout omits the spacer page.

\end{document}
~~~~

## Frozen Quarto

~~~~qmd
## Tile inventory

We recorded the tiles in *tray order*.

```{r}
#| label: tile-counts
#| echo: false
c(2L, 4L)
```

The inventory covers the east shelf.

End of inventory.
~~~~

## Working Quarto

~~~~qmd
## Tile inventory

We recorded the tiles in *tray order*.

```{r}
#| label: tile-counts
#| echo: true
c(2L, 4L, 7L)
```

The inventory covers the west shelf.

End of inventory.
~~~~
