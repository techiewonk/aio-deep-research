# Review a section without rewriting it

Freeze the draft and experiment inventory before reviewing. Read the abstract and introduction separately, then list material claims at their original locations, including promises that have no matching outcome. For each claim, record what to keep, narrow or withhold, and point to the evidence row or explain the gap. Compare the named groups and ask why the chosen metric answers the question. For claims about what caused a difference, look for a comparison that varies only that factor. Build a reverse outline from what each paragraph actually does; flag paragraphs that do not advance the argument. Return findings and author questions separately from the draft. Do not replace, renumber or move citations in a review pass.

The drafts and citekeys below are invented; locators are stable paragraph or table-row IDs scoped to each draft. Each Results list is complete for its fixture.

## English draft: claim inventory

```text draft-en
A1 | Grooved trays preserve clay tiles for a year [@toy-archive].
I1 | Grooved trays held more intact tiles than smooth trays at the one-week count.
I2 | Both groups started with eight tiles [@toy-log].
I3 | The cabinet in the hallway is painted blue.
M1 | At setup, the grooved and smooth groups each contained eight tiles.
R1 | Intact tile count at one week: grooved 6/8; smooth 4/8.
```

| Claim | Disposition | Evidence or uncertainty |
| --- | --- | --- |
| A1 | Withhold | R1 measures a one-week count; there is no one-year observation. The archive citekey is not an experiment in this draft. |
| I1 | Keep within the observed tray comparison | R1, intact tile count at one week (6/8 versus 4/8); do not infer a long-term effect. |
| I2 | Keep | M1, initial allocation (eight tiles to each group). |

Author question: Was there a one-year count, and if so, where are its observation date and group denominators reported?

Reverse outline: A1 promises a long-term endpoint; I1 states the observed comparison; I2 gives its baseline; I3 is irrelevant to the clay-tile comparison. Preserve `[@toy-archive]` and `[@toy-log]` in place even while flagging A1.

## 中文草稿：开篇主张与段落功能

```text draft-zh
A1 | 带槽托盘能让陶片完好保存一年 [@toy-archive]。
I1 | 与光面托盘相比，带槽托盘一周后保留了更多完好的陶片。
I2 | 本文比较两组托盘的一周完好陶片数 [@toy-log]。
I3 | 走廊的柜子是蓝色的。
M1 | 比较组：带槽托盘与光面托盘。
R1 | 一周完好陶片数：带槽托盘 6，布垫托盘 4。
```

- A1（摘要：长期终点承诺）：暂不支持；R1 只记录一周，未测量一年后的保存情况。
- I1（引言：组间结果主张）：暂缓；I1 和 M1 的对照组是光面托盘，R1 的对照组却是布垫托盘。请核对实际使用的对照组。
- I2（引言：说明评价指标）：I2 与 R1 都列出“一周完好陶片数”，但没有说明为何选择完好数量而不是完好比例，也没有说明为何以一周为观察窗口。请补充理由。
- I3（引言：无关段落）：柜子的颜色与陶片比较无关。保留原文与引文，不在审阅时修改。

## Borrador en español: cobertura de los experimentos

```text draft-es
A1 | Las bandejas ranuradas conservan las fichas de arcilla durante un año [@toy-archive].
I1 | Comparamos el recuento de fichas intactas a una semana.
I2 | La bandeja ranurada incluye una almohadilla; la bandeja lisa no la incluye [@toy-log].
I3 | El armario del pasillo es azul.
R1 | Recuento de fichas intactas a una semana: ranurada con almohadilla 6; lisa sin almohadilla 4.
C1 | La almohadilla explica la diferencia entre las bandejas.
```

- A1 (resumen, promesa de conservación a un año): falta ese desenlace en I1 (introducción), que anuncia un recuento a una semana. R1 solo contiene la métrica «Recuento de fichas intactas a una semana»; no respalda A1.
- I2 (introducción, condiciones de comparación): cambia tanto la superficie como la presencia de la almohadilla. C1 (conclusión) atribuye el resultado a la almohadilla, pero R1 no incluye una ablación: falta la misma bandeja ranurada sin almohadilla, medida a una semana con el mismo recuento. Mantener C1 sin respaldar hasta que pueda aislarse ese factor.
- I3 (introducción, digresión): el color del armario no contribuye a la comparación. Conservar el borrador y las citas sin cambios.

## Bridge proposal between adjacent subsections

```text draft-bridge
### H3-dry | Dry-room trial
D1 | In the dry-room trial, clay tiles were counted after seven days [@toy-dry].

### H3-damp | Damp-room trial
W1 | Therefore the grooved tray is superior in every room.
W2 | In the damp-room trial, clay tiles were counted after two days [@toy-damp].
```

The jump from `H3-dry/D1` to `H3-damp/W1` is a non sequitur. `H3-damp/W2` changes both the room condition and the observation window. The dry-room count at seven days and damp-room count at two days do not establish superiority in either room or across rooms. Flag W1 for separate author review; proposing a bridge does not silently remove W1.

Candidate bridges for the boundary `H3-dry` → `H3-damp`:

```text bridge-proposal
The dry-room trial counted tiles at seven days; the next subsection reports the damp-room count at two days.
```

```text bridge-declined
The grooves also reduce breakage in cold rooms.
```

Record the first as proposal `bridge-condition`, anchored after D1, with D1 and W2 as its evidence. It introduces no test result. Decline `bridge-cold`: neither subsection reports a cold-room comparison. Do not offer the declined text for preview. Leave the good bridge unapplied unless the reviewer explicitly selects it for the exact frozen base; selection creates a preview, not a change to the source, and does not resolve W1.

From a checkout, run `node --test test/research-manuscript-drafting/multilingual-section-review-and-bridge.test.mjs`. To replay the opt-in preview, set `FRAGMENT_157317EE0AA2BB20_SCRATCH` to an existing trusted local scratch directory before running the same command. The replay verifies the worked examples' locators, comparisons, citation preservation and preview behavior. It does not infer claims or paragraph roles from unseen drafts, verify real citations, or authenticate approval.
