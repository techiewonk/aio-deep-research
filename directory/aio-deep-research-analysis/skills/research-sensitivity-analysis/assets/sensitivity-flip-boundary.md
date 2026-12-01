# Sensitivity flip boundary

Use `reportFlipBoundary({ grid, baseline, runs, endpoints, tolerance })` from [the flip-boundary checker](../scripts/check-sensitivity-flip-boundary.mjs) to report a grid flip and a continuous bracket together. The checker also exports `finiteFlip(grid, baseline, runs)` and `bracketFlip(endpoints, tolerance)` for separate checks on recorded inputs. It does not run an analysis or update claim state.

## Finite grid

Supply a declared grid of distinct integer points (absolute value at most `1_000_000_000`) and recorded Boolean decisions in `runs` (`[point, decision]` pairs). Include the baseline in both the grid and the runs. Distance is `|point - baseline|`. An unrun cell has no observed decision: report the nearest **observed** flip, but call it minimal **on that grid** only if every closer cell was run and retained the baseline decision.

In the fictional fixture, the continuous score is `setting - 1.875`, and a nonnegative score yields `true`. On the declared integer grid, the observed flip is at `2`, distance two from baseline `0`. The closer cell `-1` was not run, so the report does not call that flip minimal. If both distance-one cases are observed and retain the baseline decision, `2` is minimal on that grid.

## Continuous bracket

Supply two ordered `endpoints` (`{ point, decision }` records) with finite points and opposite Boolean decisions, and a finite positive tolerance. The width and tolerance are expressed in the same units as the setting. The check compares Node numeric values, not exact real-number quantities. It does not establish a unique crossing or global minimality or extrapolate beyond the bracket. The combined report explicitly labels unsampled crossings outside the bracket `unknown`.

The continuous bracket is `[1.75, 2]`: the lower outcome is `false`, the upper outcome is `true`, and its width of `0.25` meets the tolerance of `0.25`. The bracket remains valid but misses the width target at a tolerance of `0.125`.

## Replay

From the checkout root, exercise the two checks separately or replay the shared fixture:

```sh
node --input-type=module -e "import {finiteFlip,bracketFlip} from './skills/research-sensitivity-analysis/scripts/check-sensitivity-flip-boundary.mjs'; console.log(finiteFlip([-1,0,1,2],0,[[0,false],[1,false],[2,true]])); console.log(bracketFlip([{point:1.75,decision:false},{point:2,decision:true}],0.25));"
node --test test/research-sensitivity-analysis/scripts/check-sensitivity-flip-boundary.test.mjs
```

For bias groupings and other checks on recorded inputs, see [Recorded sensitivity checks](frozen-grid-and-falsification-sensitivity.md#check-proxy-dependence-and-decision-flips).
