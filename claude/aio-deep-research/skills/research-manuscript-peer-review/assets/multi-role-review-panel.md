# Run a multi-role review panel

One reviewer tends to see the problems their training prepares them to see. A panel of separated roles covers more ground, as long as the roles stay independent until synthesis.

## Roles

| Role | Reviews | Does not review |
|---|---|---|
| Editor | Fit to venue scope and audience, contribution size, overall readiness | Statistical detail |
| Methodology reviewer | Design, measurement, analysis, reproducibility, reporting checklist | Writing style |
| Domain reviewer | Correctness against the field's knowledge, closest prior work, novelty | Venue fit |
| Perspective reviewer | Value to a neighboring audience: practitioners, another discipline, or affected groups | Technical correctness |
| Adversarial reviewer | The strongest counter-argument (see `research-adversarial-review`) | Balanced assessment |

Adjust the roles to the venue; keep at least three, including one adversarial role.

## Procedure

1. **Freeze the artifact** at one revision for the whole panel.
2. **Give each role its brief** (scope, criteria, severity norm) and run the roles independently. No role sees another's findings before submitting its own.
3. **Collect findings** in one table: role, locator, finding, severity, resolution path.
4. **Synthesize.** Merge duplicate findings and keep every role that raised them. Where roles disagree, record both positions and the evidence each relies on; do not average them away. Rank findings by severity, then by how many roles raised them.
5. **Decide per finding** (author owners): accept and revise, rebut with evidence, or defer with a reason. The editorial summary states the overall recommendation and the findings that drive it.

## Output

A panel record with: the artifact revision, each role's brief and independent findings, the merged table with disagreements kept, the editorial summary, and the per-finding decisions. Revisions are verified later by `research-revision-verification`.
