import { refreshQuoteLedger } from '../../research-qualitative-analysis/scripts/check-located-qualitative-evidence-and-coding-handoffs.mjs';

const groups = ['group-a', 'group-b'];

// Decision handoff for the fictional arrow exercise, not a general rollout gate.
export function discoveryDecisionBrief({ sources, reports }) {
  for (const { group, stance, span } of reports) {
    if (!groups.includes(group) || !['support', 'contrary'].includes(stance) || !span) {
      throw new Error('Each coded report needs a known group, stance and source span');
    }
  }
  const ledger = refreshQuoteLedger(sources, [], reports.map(({ id, span }) =>
    ({ id, span, wordingPermitted: true })));
  const byReport = new Map(ledger.entries.map(entry => [entry.id, entry]));
  const jointDisplay = groups.map(group => {
    const rows = reports.filter(report => report.group === group).map(({ id, stance }) => {
      const { locator, wording } = byReport.get(id);
      return { id, stance, locator, excerpt: wording };
    });
    return {
      group,
      support: rows.filter(row => row.stance === 'support'),
      contrary: rows.filter(row => row.stance === 'contrary'),
    };
  });
  const support = jointDisplay.flatMap(row => row.support);
  const contrary = jointDisplay.flatMap(row => row.contrary);
  const all = [...support, ...contrary];
  const refs = rows => rows.map(({ id, locator }) => ({ report: id, locator }));
  const contrast = jointDisplay.some(left => left.support.length &&
    jointDisplay.some(right => right.group !== left.group && right.contrary.length));
  return {
    scope: 'fictional-coded-reports-only',
    theme: 'The arrow helps people find the first setup step.',
    jointDisplay,
    confidence: {
      level: 'low',
      reason: contrast ? 'Groups report conflicting experiences; first-step success was not measured.'
        : 'The available reports do not establish first-step success or resolve group differences.',
      evidence: refs(all),
    },
    explanations: [
      { id: 'cue-placement', hypothesis: 'Placement makes the arrow easier for some to notice.', compatibleWith: refs(all) },
      { id: 'prior-practice', hypothesis: 'Prior practice helps some find the step regardless of arrow placement.', compatibleWith: refs(all) },
    ],
    validation: {
      question: 'Does finding the first step follow arrow placement or prior practice?',
      status: 'proposed-not-performed',
      groups: [...groups],
      vary: { arrowPlacement: ['current', 'relocated'], priorPractice: ['none', 'practice'] },
      heldFixed: ['task', 'wording', 'observation-window'],
      measure: 'Share of eligible first attempts that find the first correct setup step without a hint.',
      discriminators: [
        {
          observation: 'At both practice levels, the share is higher with relocation than with the current arrow, within each group.',
          countsAgainst: 'prior-practice',
        },
        {
          observation: 'Neither practice level shows a relocation advantage, but the share is higher with practice at both arrow placements, within each group.',
          countsAgainst: 'cue-placement',
        },
      ],
      otherwise: 'unresolved',
      evidence: refs(all),
    },
    options: [
      { id: 'rollout', disposition: 'not-supported',
        rationale: 'A favorable report cannot establish first-step success across groups.', evidence: refs(all) },
      { id: 'redesign', disposition: 'test-only',
        rationale: 'Test relocation against the prior-practice explanation; do not assume it is a fix.', evidence: refs(contrary) },
      { id: 'defer', disposition: 'recommended',
        rationale: 'Wait for the discriminating comparison; the coded reports do not establish either explanation.', evidence: refs(all) },
    ],
    recommendation: 'defer',
  };
}
