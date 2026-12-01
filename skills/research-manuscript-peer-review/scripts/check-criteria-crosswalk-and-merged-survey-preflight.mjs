import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

// Original, fictional review packet. Its checklist is not a venue policy or an authorized excerpt.
export const packet = freeze({
  checklist: {
    version: 'fictional-paper-folding-ml-workshop-2031-v1',
    items: [
      ['seed-policy', 'State the rule for seed selection.'],
      ['code-availability', 'Provide code or a usable access route.'],
      ['measurement-units', 'Name the unit of the reported time.'],
      ['disclosure', 'Report any competing-interest disclosure.'],
      ['source-dates', 'State the source search dates (critical).'],
      ['eligibility', 'Specify the screening threshold.'],
      ['device-calibration', 'Report device calibration if a physical timing device was used.'],
    ],
  },
  manuscript: {
    'Methods / seed policy': 'Use seed 17 for every reference simulation.',
    'Methods / code availability': 'No code or access route is available.',
    'Methods / scope': 'This survey uses simulated benchmark timings; no physical timing device was used.',
    'Methods / search sources': 'The exercise searched the local fold-guide catalog.',
    'Methods / eligibility': 'Include sufficiently detailed guides.',
    'Results / elapsed time': 'Median simulated elapsed time: 12.',
    'Results / family definitions': 'Family A contains curved folds only.',
    'Results / summary table': '[INSERT EXAMPLE ROW]',
    'Discussion / scope': '[TEMPLATE: Explain scope here.]',
  },
  supplement: { 'Declarations / competing interests': 'The fictional authors declare no competing interests.' },
  screening: { screened: 10, excluded: 4, included: 6 },
  flowFigure: { 'Figure 1 / included node': 7 },
  taxonomy: { 'v2 / Family A': 'Family A contains straight folds only.' },
  outline: {
    'Results / family definitions': { owner: 'Taxonomy editor' },
    'Results / summary table': { owner: 'Table curator' },
    'Results / comparison table': { owner: 'Exhibit editor', plannedExhibit: 'table' },
    'Discussion / scope': { owner: 'Discussion editor' },
  },
  rounds: [{ round: 1, perspectives: [
    { role: 'scope reader', kind: 'simulated', text: 'The fold-guide survey fits the workshop’s comparison track.' },
    { role: 'methods reader', kind: 'simulated', text: 'It does not fit: the track expects primary benchmark results, not a survey.' },
  ] }],
});

const pins = input => Object.fromEntries(Object.entries(input).map(([name, value]) => [name, digest(value)]));
export const frozenPins = freeze(pins(packet));

export function reviewPacket(input = packet) {
  const before = pins(input);
  if (Object.keys(frozenPins).length !== Object.keys(before).length ||
      Object.entries(frozenPins).some(([name, hash]) => before[name] !== hash)) {
    throw new Error('Not the fixed review packet');
  }
  const locate = (artifact, heading) => ({ artifact, heading, digest: before[artifact], quote: input[artifact][heading] });
  const rows = [
    ['seed-policy', 'present', 'manuscript', 'Methods / seed policy', 'Fixed seed stated; execution not checked.'],
    ['code-availability', 'missing', 'manuscript', 'Methods / code availability', 'Neither code nor access route supplied.', 2],
    ['measurement-units', 'missing', 'manuscript', 'Results / elapsed time', 'A number is reported without a time unit.', 3],
    ['disclosure', 'present', 'supplement', 'Declarations / competing interests', 'Located in supplement only.'],
    ['source-dates', 'missing', 'manuscript', 'Methods / search sources', 'The source is named without search dates.', 1],
    ['eligibility', 'unclear', 'manuscript', 'Methods / eligibility', '“Sufficiently detailed” does not specify a threshold.', 4],
    ['device-calibration', 'inapplicable', 'manuscript', 'Methods / scope', 'Simulated timings use no physical device.'],
  ].map(([id, status, artifact, heading, reason, priority]) => ({ id, status, evidence: locate(artifact, heading), reason, ...(priority ? { priority } : {}) }));
  const { screened, excluded, included } = input.screening;
  const expected = screened - excluded;
  if (included !== expected) throw new Error('Screening receipt does not reconcile');
  const count = locate('flowFigure', 'Figure 1 / included node');
  const flow = count.quote === included ? null : { status: 'inconsistent', expected: included, figure: count,
    screening: ['screened', 'excluded', 'included'].map(key => locate('screening', key)) };

  const finding = (id, heading, evidence) => ({ id, heading, owner: input.outline[heading].owner, evidence });
  const family = locate('manuscript', 'Results / family definitions');
  const definition = locate('taxonomy', 'v2 / Family A');
  const survey = [];
  // The fixture uses exact canonical definitions, not a natural-language conflict detector.
  if (family.quote !== definition.quote) survey.push(finding('taxonomy-conflict', family.heading, [family, definition]));
  for (const [heading, plan] of Object.entries(input.outline)) {
    if (plan.plannedExhibit && !Object.hasOwn(input.manuscript, heading)) {
      survey.push(finding('missing-exhibit', heading, [locate('outline', heading),
        { artifact: 'manuscript', heading, digest: before.manuscript, status: 'absent' }]));
    }
    const passage = locate('manuscript', heading);
    if (passage.quote?.startsWith('[INSERT ')) survey.push(finding('placeholder-row', heading, [passage]));
    if (passage.quote?.startsWith('[TEMPLATE:')) survey.push(finding('template-note', heading, [passage]));
  }
  return {
    scope: 'fictional-local-review', checklistVersion: input.checklist.version, before, after: pins(input),
    manuscriptDigest: before.manuscript, rerun: 'not performed', rows,
    unresolved: rows.filter(row => row.priority).sort((a, b) => a.priority - b.priority).map(row => row.id),
    criticalMissing: rows.filter(row => row.id === 'source-dates' && row.status === 'missing').map(row => row.id),
    flow, survey, rounds: structuredClone(input.rounds), roundsDigest: before.rounds,
  };
}

export function receiptStatus(receipt, manuscript) {
  return receipt.manuscriptDigest === digest(manuscript) ? 'current' : 'stale';
}

// Structural prerequisite only; this cannot authenticate a person or confer approval.
export function humanDispositionStatus(receipt, manuscript, disposition) {
  if (receiptStatus(receipt, manuscript) !== 'current') return 'withheld: stale review';
  if (disposition?.kind !== 'human-disposition' || disposition.origin !== 'separate-human-record' ||
      typeof disposition.decisionText !== 'string' || !disposition.decisionText.trim()) {
    return 'withheld: separate human disposition required';
  }
  if (disposition.manuscriptDigest !== receipt.manuscriptDigest || disposition.roundsDigest !== receipt.roundsDigest) {
    return 'withheld: stale disposition';
  }
  return 'structurally bound; provenance and decision require human verification';
}

// Both direct entry points run the same demo; imports run neither.
const invokedUrl = process.argv[1] && pathToFileURL(process.argv[1]).href;
if (invokedUrl === import.meta.url || invokedUrl === new URL('./check-criteria-crosswalk-and-merged-survey-preflight.mjs', import.meta.url).href) {
  const report = reviewPacket();
  console.log(JSON.stringify({ ...report, humanDisposition: humanDispositionStatus(report, packet.manuscript) }, null, 2));
}
