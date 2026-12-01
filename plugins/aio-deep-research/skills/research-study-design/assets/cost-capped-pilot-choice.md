# Cost-capped pilot choice

This is a paper-only study-design and pilot-readiness example. The open question is whether a reminder improves the number of desks that close on time in one shift, compared with the current procedure. The independent unit is a desk assigned once to one arm; the toy design assumes separately staffed desks and no spillover. Logs from the same desk do not add independent units. Require two distinct desks per arm to check basic replication in both arms. This is a toy feasibility floor, not a power calculation or evidence of a real effect.

| Alternative | Assigned desks (control / reminder) | Maximum attempts / exposures | Worst-case cost | Decision |
| --- | --- | ---: | ---: | --- |
| `repeat-two` | `c1` / `r1` | 8 / 8 | 8 credits | Exclude: only one independent desk per arm, even with eight exposures. |
| `four-desks` | `c1`, `c2` / `r1`, `r2` | 8 / 4 | 16 credits | Select on paper: meets the replication floor and stays within all caps. |

Every attempt, even one aborted before exposure, uses one attempt and costs the declared rate. Exposure counts the start of a desk's assigned procedure whether or not the outcome is recorded. In `four-desks`, retry only an attempt that ended before exposure, at most once per desk. Stop before an attempt whose worst case would cross a per-desk or global ceiling; no borrowing, discretionary retries, or extra spend. An absent attempt or exposure cap is ineligible even if the expected cost looks affordable. Exclude plans whose finite worst case exceeds any global ceiling. Among eligible plans, choose the lowest worst-case cost; use ascending ID to break ties.

**Prespecified checkpoint for `four-desks`.** A cap breach or procedural violation takes precedence: stop and retain the deviation, not an outcome conclusion. When measurement is closed, stop as inconclusive if any of the four desks lacks a recorded result. Otherwise count on-time desks in each arm and subtract the control count from the reminder count. A difference of 2 stops with a feasibility signal for separate review; a difference of 1 means iterate the design on paper only; 0 or less stops for no signal. This does not support causal efficacy or scaling. Retain each attempt and its result (including failure and missingness) in any future, separately approved procedure; any revised pilot needs a new reviewed plan and separate authorization. Neither selection nor the checkpoint authorizes or starts a run.

```cost-capped-pilot-choice-v1
{
  "minDesksPerArm": 2,
  "limits": { "attempts": 8, "exposures": 8, "credits": 16 },
  "options": [
    { "id": "repeat-two", "control": ["c1"], "reminder": ["r1"], "attemptsPerDesk": 4, "exposuresPerDesk": 4, "creditsPerAttempt": 1 },
    { "id": "four-desks", "control": ["c1", "c2"], "reminder": ["r1", "r2"], "attemptsPerDesk": 2, "exposuresPerDesk": 1, "creditsPerAttempt": 2 }
  ]
}
```

The local checker exports `checkCostCappedPilotChoice(markdownBytes, expectedSha256, ledger?)`. Pass at most 8 KiB of exact Markdown bytes as a `Buffer` and a separately recorded SHA-256. In the structured block, `null` denotes an uncapped per-desk limit. For a closed synthetic checkpoint, supply at most 64 rows in attempt order as `[desk, exposed, onTime]`; use `null` for an unobserved outcome and `false` for an observed late closure. Omit the ledger to check the plan only. The checker does not verify independent staffing, actual costs, observations, provenance, approvals, or launch readiness.
