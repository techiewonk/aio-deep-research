import assert from 'node:assert/strict';
import test from 'node:test';
import { assessTransfer } from '../../skills/research-theory-mapping/scripts/check-structural-analogy-transfer.mjs';
import {
  discriminateRivals, drillWhy, glossaryBinding, glossaryWriteback, graphPathReceipt,
  reviewAnalogy, reviewMechanism, reviewRetrospective, reviewStructure, revisePrinciple, theoryCodeTrace,
} from '../../skills/research-theory-mapping/scripts/check-theory-mapping-records.mjs';

const evidence = (locator, excerpt) => ({ source: 'fictional-library-log', revision: 'r1', locator, excerpt });
function spans(excerpts) {
  let offset = 0;
  const refs = excerpts.map((excerpt, i) => {
    const ref = { ...evidence(`entry ${i + 1}`, excerpt), start: offset, end: offset + excerpt.length };
    offset = ref.end + 1;
    return ref;
  });
  return { source: { id: refs[0].source, revision: refs[0].revision, text: excerpts.join('\n') }, refs };
}

test('joint inputs, independent rival and sequential why stopping rule coexist', () => {
  const { source, refs } = spans(['The cart was idle.', 'No delivery ticket reached the desk.', 'Storage keys moved.']);
  const result = drillWhy({ source, effect: { id: 'idle', quote: refs[0].excerpt }, space: ['staffing', 'keys', 'tickets'],
    routes: [
      { id: 'staffing', family: 'staffing', kind: 'joint-and', inputs: ['A', 'B'],
        toyCases: { '00': false, '10': false, '01': false, '11': true }, check: { description: 'Four availability contrasts' } },
      { id: 'keys', family: 'keys', kind: 'independent-candidate', check: { description: 'Review key checkout' } },
      { id: 'tickets', family: 'tickets', kind: 'unresolved-path', check: { description: 'Look for a dispatch handoff' } },
    ], steps: [{ from: 'idle', to: 'no-ticket', evidence: refs[1] }, { from: 'no-ticket', to: 'handoff' },
      { from: 'handoff', to: 'moved-keys', evidence: refs[2] }],
  });
  assert.equal(result.branches[0].toyComparison.disposition, 'matches-AND-in-toy-cases');
  assert.equal(result.branches[1].kind, 'independent-candidate');
  assert.equal(result.branches[2].path.status, 'unresolved');
  assert.deepEqual(result.trace.map(row => row.status), ['evidence-recorded', 'unresolved', 'not-reached']);
  assert.equal(result.rootClaim, 'not-established');
  assert.equal(result.trace[0].evidence.locator, 'entry 2');
  assert.equal(result.trace[2].evidence, undefined);
});

test('changed selected glossary surface forms block all updates; unchanged matches enrich only the selection', () => {
  const link = evidence('line 7', 'Cart return window means the scheduled slot.');
  const oldLink = evidence('line 3', 'The return window is posted.');
  const other = { id: 'queue', term: 'queue', surfaceForms: ['wait line'], sourceLinks: [evidence('line 8', 'Wait line refers to desk service.')] };
  const selected = { id: 'slot', term: 'return window', surfaceForms: ['return window', 'return slot'], sourceLinks: [link] };
  const proposals = [selected, { ...other, surfaceForms: ['desk line'] }];
  const entries = [{ ...selected, sourceLinks: [oldLink] }, other];
  // Synthetic review binding to exercise stale-content rejection; no human approval is asserted.
  const approval = { id: selected.id, binding: glossaryBinding(selected) };
  const changed = [{ ...selected, surfaceForms: ['return slot', 'late return'] }, proposals[1]];
  const frozen = structuredClone(entries);
  assert.deepEqual(glossaryWriteback({ entries, proposals: changed, approval }), { status: 'blocked', entries: frozen });
  const accepted = glossaryWriteback({ entries, proposals, approval });
  assert.equal(accepted.status, 'selected-update-preview');
  assert.deepEqual(accepted.entries[0].sourceLinks, [oldLink, link]);
  assert.deepEqual(accepted.entries[1], other);
  assert.deepEqual(entries, frozen);
});

const roles = ['request', 'reply'];
const space = (from, to, timing) => ({ roles, goals: [], constraints: { timing }, dynamics: [], projectionCandidates: [],
  omittedFeatures: [], relations: [{ from, to, kind: 'prompts', invariant: 'one notice per request' }] });
const transfer = { version: 1, regime: 'booking desk', source: space(...roles, 'instant'),
  target: space(...roles, 'next-day'), correspondence: { request: 'request', reply: 'reply' },
  contrast: { condition: '30-minute booking window', observable: 'notice before close', transferPrediction: 'yes',
    rivalPrediction: 'no', invalidatingOutcome: 'no' } };

test('structural transfer blocks timing and reversed direction; a source property is not emergent', () => {
  const delayed = assessTransfer(transfer);
  assert.deepEqual(delayed.structure.constraints[0], { key: 'timing', expected: 'instant', actual: 'next-day', status: 'mismatch' });
  assert.equal(delayed.functionalTransfer, 'blocked');
  assert.equal(delayed.contrast.status, 'unperformed');
  assert.notEqual(delayed.contrast.transferPrediction, delayed.contrast.rivalPrediction);
  const reverse = { ...transfer, target: space('reply', 'request', 'instant') };
  const blend = { factors: ['tickets', 'noticeboard'], outcomes: [{ id: 'trace', measure: 'traceable',
    sourceMeasures: ['traceable', 'traceable'], blendMeasure: 'traceable', rule: 'any', requires: ['tickets'] }],
  projections: [
    { factor: 'tickets', feature: 'tracking number', evidence: evidence('ticket desk 2', 'Each ticket has a number.'), limit: 'One desk only' },
    { factor: 'noticeboard', feature: 'public reminder', evidence: evidence('board 4', 'The board lists reminders.'), limit: 'No remote access' },
  ] };
  const result = reviewAnalogy({ transfer: reverse, blend });
  assert.equal(result.structure.relations[0].status, 'direction-invariant-mismatch');
  assert.equal(result.functionalTransfer, 'blocked');
  assert.equal(result.emergence[0].status, 'already-in-source');
  assert.equal(result.emergence[0].interaction, null);
  assert.deepEqual(result.projections, blend.projections);
});

test('component evidence and typed hierarchy do not promote unsupported or cyclic links', () => {
  const source = evidence('instrument 1', 'The form has a prompt, a scoring panel and a note box.');
  const nodes = [
    { id: 'prompt', function: 'Present the question', evidence: source },
    { id: 'panel', function: 'Record rubric marks', evidence: evidence('rubric 2', 'Record marks in the panel.') },
    { id: 'note', function: 'Capture comments' },
    ...['assessment', 'exercise', 'review', 'loop-1', 'loop-2', 'loose'].map(id => ({ id })),
  ];
  const link = (id, from, to, type, evidence) => ({ id, from, to, type, evidence });
  const graph = reviewStructure({ nodes, links: [
    link('d1', 'panel', 'prompt', 'depends-on', evidence('rubric 4', 'Score the answer to the prompt.')),
    link('d2', 'note', 'panel', 'depends-on'), link('p1', 'prompt', 'assessment', 'part-of', source),
    link('s1', 'assessment', 'exercise', 'subsumption', source), link('s2', 'exercise', 'review', 'subsumption', source),
    link('s3', 'loop-1', 'loop-2', 'subsumption', source), link('s4', 'loop-2', 'loop-1', 'subsumption', source),
    link('s5', 'exercise', 'loop-1', 'subsumption', source),
  ] });
  assert.deepEqual(graph.components.map(row => [row.id, row.evidence?.locator]),
    [['prompt', 'instrument 1'], ['panel', 'rubric 2'], ['note', undefined]]);
  assert.deepEqual(graph.links.slice(0, 2).map(row => [row.status, row.evidence?.locator]),
    [['evidenced', 'rubric 4'], ['unresolved', undefined]]);
  assert.deepEqual(graph.inferred, [{ from: 'assessment', to: 'review', type: 'subsumption', via: ['s1', 's2'] }]);
  assert.deepEqual(graph.roots, ['review']);
  assert.deepEqual(graph.depths, [{ id: 'assessment', depth: 2 }, { id: 'exercise', depth: 1 }, { id: 'review', depth: 0 }]);
  assert.deepEqual(graph.cycle, ['loop-1', 'loop-2']);
  assert.deepEqual(graph.links.filter(row => row.status === 'quarantined').map(row => row.id), ['s3', 's4', 's5']);
  assert.deepEqual(graph.orphans, ['note', 'loose']);
});

test('a relabeling reuses observed inputs while a restricted held-out prediction earns coverage', () => {
  const fact = (id, role, origin, outcome) => ({ id, role, origin, outcome, possible: ['short', 'long'],
    evidence: evidence(id, `${origin} coded ${outcome}.`) });
  const facts = [fact('pilot', 'observed', 'week 1', 'short'), fact('copy', 'held-out', 'week 1', 'short'),
    fact('later', 'held-out', 'week 4', 'long')];
  const fitPilot = { id: 'pilot', allows: ['short'] };
  const [relabel, model] = discriminateRivals({ facts, models: [
    { id: 'relabel', inputs: ['pilot'], limits: 'A short queue is just relabeled as low congestion.',
      predictions: [fitPilot, { id: 'copy', allows: ['short'] }, { id: 'later', allows: ['short', 'long'] }] },
    { id: 'capacity', inputs: ['pilot'], limits: 'Weekday tutorial desks only; not a causal identification.',
      predictions: [fitPilot, { id: 'later', allows: ['long'] }] },
  ] });
  assert.deepEqual([relabel, model].map(row => row.predictions[0].status), ['matches', 'matches']);
  assert.equal(relabel.predictions[1].reusedInput, true);
  assert.equal(relabel.predictions[1].independent, false);
  assert.deepEqual(relabel.independentCoverage, []);
  assert.deepEqual(model.independentCoverage, ['week 4']);
  assert.deepEqual(model.predictions[2].excluded, ['short']);
  assert.deepEqual(relabel.predictions[2].excluded, []);
  assert.deepEqual(model.predictions[2].evidence, facts[2].evidence);
  assert.match(model.limits, /Weekday tutorial desks/);
});

test('two-hop graph receipt retains citation vs reviewed support and exact per-release evidence', () => {
  const { source, refs } = spans(['The floor guide cites the welcome packet.', 'The packet supports the posted room limit.']);
  const input = { release: 'fictional-r4', sources: [source], path: ['cite', 'support'], edges: [
    { id: 'cite', from: 'guide', to: 'packet', type: 'cites', evidence: refs[0] },
    { id: 'support', from: 'packet', to: 'room-limit', type: 'supports', evidence: refs[1], reviewed: true },
  ] };
  const result = graphPathReceipt(input);
  assert.deepEqual(result.hops.map(hop => [hop.type, hop.status, hop.release, hop.evidence]),
    [['cites', 'recorded', 'fictional-r4', refs[0]], ['supports', 'recorded', 'fictional-r4', refs[1]]]);
  assert.equal(result.inferredRelevance, 'not-assessed');
  for (const invalid of [null, { ...refs[0], revision: 'older' }, { ...refs[0], start: 1 }]) {
    const altered = structuredClone(input);
    altered.edges[0].evidence = invalid;
    altered.edges[1].reviewed = false;
    const hops = graphPathReceipt(altered).hops;
    assert.deepEqual(hops.map(row => row.status), ['unverified', 'unverified']);
    assert.equal(hops[0].evidence, null);
  }
  assert.throws(() => graphPathReceipt({ ...input, path: ['support', 'cite'] }), /disconnected/);
});

test('formula-code crosswalk reports gaps in both directions despite a passing fixture', () => {
  const score = base => base + 2;
  const happyPath = { fixture: 'base plus attendance credits', passed: score(3) === 5 };
  const code = evidence('score toy expression', 'base + 2');
  const premise = evidence('scoring note §1', 'Start at the base mark.');
  const result = theoryCodeTrace({ factors: [{ id: 'base' }, { id: 'weight' }],
    branches: [{ id: 'usual' }, { id: 'bonus' }], happyPath,
    links: [{ factor: 'base', branch: 'usual', code, premise }, { factor: 'base', branch: 'bonus', code }] });
  assert.equal(result.happyPath.passed, true);
  assert.deepEqual(result.unmappedFactors, ['weight']);
  assert.deepEqual(result.unsupportedBranches, ['bonus']);
  assert.equal(result.links[1].premise, null);
});

test('normative countercase revises only the rule and keeps the trade-off open', () => {
  const observations = [evidence('calendar 1', 'Two clubs asked for the room.'), evidence('calendar 2', 'Only one slot was open.')];
  const result = revisePrinciple({ principle: 'Give the room to the first requester', observations,
    countercase: { challenge: 'One club has no other meeting slot', evidence: evidence('calendar 3', 'One schedule has no alternative.') },
    revision: 'Consider alternative slots before request order', tradeoff: 'Exceptions reduce predictability' });
  assert.deepEqual(result.observations, observations);
  assert.notEqual(result.prior, result.revision);
  assert.equal(result.countercase.evidence.locator, 'calendar 3');
  assert.deepEqual(result.tradeoff, { description: 'Exceptions reduce predictability', status: 'unresolved' });
  assert.equal(result.scope, 'normative-review-only');
  assert.equal(result.compliance, undefined);
});

test('retrospective evidence blocks unequal windows and keeps dated rival drivers and a held-out site', () => {
  const src = (locator, excerpt) => ({ id: 'fictional-enrollment-ledger', revision: 'fall-2', locator, excerpt });
  const focal = { site: 'north', date: '2026-10-09', observable: 'renewals', season: 'fall', windowDays: 14,
    protocolRevision: 'v2', value: 21, source: src('row 12', 'There were 21 renewals.') };
  const input = { focal, comparator: { ...focal, date: '2026-09-12', windowDays: 7, value: 9,
    source: src('row 9', 'There were 9 renewals.') },
  proposedChange: 'new signup form', focalChangeEvidence: evidence('change note 3', 'North introduced the new signup form.'),
  concurrentChange: { date: focal.date, rival: 'recruitment', source: src('row 13', 'Recruitment expanded that day.') },
  earlierTrend: { date: '2026-09-03', rival: 'seasonal uptake', source: evidence('trend 2', 'Renewals were rising before the form.') },
  countercase: { ...focal, site: 'south', date: '2026-10-13', value: 10, changeObserved: false,
    source: src('row 19', 'South introduced the form but renewals did not rise.'),
    heldConstant: { factor: 'recruitment', evidence: evidence('south note 5', 'Recruitment stayed unchanged.') } },
  };
  const result = reviewRetrospective(input);
  assert.equal(result.comparison, 'blocked');
  assert.deepEqual(result.differences, ['windowDays']);
  assert.equal(result.focalChangeEvidence.locator, 'change note 3');
  assert.equal(result.rivals[0].observation.source.locator, 'trend 2');
  assert.equal(result.rivals[1].observation.source.locator, 'row 13');
  assert.equal(result.rivals[1].heldOut.source.locator, 'row 19');
  assert.equal(result.rivals[1].heldOut.heldConstant.evidence.locator, 'south note 5');
  assert.equal(result.transfer.status, 'unsupported');
  const unknown = reviewRetrospective({ ...input, countercase: { ...input.countercase, heldConstant: null } });
  assert.equal(unknown.rivals[1].heldOut, null);
});

test('mechanism review qualifies pathways, signed loops, evidence conflicts and intended and unintended projections', () => {
  const { source, refs } = spans([
    'Additional morning slots directly caused more self-service returns in the desk demo.',
    'Self-service returns may let clerks clear the queue sooner.',
    'When the queue grew, the roster added morning slots at the next shift.',
    'In the third room queues grew without a roster change.',
    'Evening requests and morning staffing moved together.',
    'Additional slots alone did not guarantee more self-service returns.',
    'A returned cart causes an available cart sign to light up.',
    'A lit sign prompts another cart return in the desk demonstration.',
    'The desk note asserts that extra morning slots reduce evening desk hours.',
    'The clerk claims self-service returns directly shorten the queue.',
  ]);
  const item = (i, type = 'direct', stance = 'supports') => ({ ref: refs[i], type, stance });
  const claim = (id, from, to, sign, evidence, extra = {}) => ({ id, from, to, sign, mechanism: id, evidence, ...extra });
  const claims = [
    claim('returns', 'slots', 'returns', 1, [item(0)], { sufficiency: { verdict: 'insufficient', ref: refs[5] } }),
    claim('clerks', 'returns', 'clerks', 1, [item(1, 'inferred')]),
    claim('gap', 'clerks', 'queue', null, [], { mechanism: null }),
    claim('roster', 'queue', 'slots', 1, [item(2)], { delay: 1 }),
    claim('correlation', 'slots', 'evening', null, [item(4, 'correlation')]),
    claim('cart-sign', 'returns', 'sign', 1, [item(6)]),
    claim('new-return', 'sign', 'returns', 1, [item(7)]),
    claim('evening-cut', 'slots', 'hours', -1, [item(8, 'asserted')]),
    claim('access-gap', 'hours', 'evening', null, []),
    claim('immediate-queue', 'returns', 'queue', -1, [item(9, 'asserted')]),
  ];
  const input = { nodes: ['slots', 'returns', 'clerks', 'queue', 'evening', 'sign', 'hours']
    .map(id => ({ id, type: 'desk-process' })), sources: [source], claims,
  paths: [{ id: 'mediated', claims: ['returns', 'clerks', 'gap'] }, { id: 'rival', rival: true, claims: ['returns', 'immediate-queue'] }],
  loops: [{ id: 'reinforcing', claims: ['cart-sign', 'new-return'] },
    { id: 'balancing', claims: ['returns', 'immediate-queue', 'roster'] },
    { id: 'unknown', claims: ['returns', 'clerks', 'gap', 'roster'] }],
  projections: [{ id: 'queues', kind: 'intended', outcome: 'shorter queues', assumptions: ['desk can clear carts'],
    claims: ['returns', 'clerks', 'gap'] },
  { id: 'access', kind: 'unintended', outcome: 'less evening access', assumptions: ['staff hours are fixed'],
    claims: ['evening-cut', 'access-gap'] }] };
  const before = reviewMechanism(input);
  assert.deepEqual(before.loops.map(row => row.polarity), ['reinforcing', 'balancing', 'indeterminate']);
  assert.equal(before.loops[2].delays.at(-1), 1);
  const signRemoved = claims.map(row => row.id === 'new-return' ? { ...row, sign: null } : row);
  assert.equal(reviewMechanism({ ...input, claims: signRemoved }).loops[0].polarity, 'indeterminate');
  const disputed = claims.map(row => row.id === 'roster' ? { ...row, evidence: [...row.evidence, item(3, 'direct', 'contradicts')] } : row);
  const result = reviewMechanism({ ...input, claims: disputed });
  assert.equal(result.loops[1].polarity, 'indeterminate');
  const roster = result.edges.find(row => row.id === 'roster');
  assert.equal(before.edges.find(row => row.id === 'roster').confidence, 'observed');
  assert.equal(roster.confidence, 'disputed');
  assert.deepEqual(roster.supports, before.edges.find(row => row.id === 'roster').supports);
  assert.deepEqual(roster.supports[0].span, refs[2]);
  assert.deepEqual(roster.contradicts[0].span, refs[3]);
  const correlation = result.unresolved.find(row => row.id === 'correlation');
  assert.deepEqual(correlation.excluded[0].span, refs[4]);
  assert.ok(!result.edges.some(row => row.id === correlation.id));
  const { clarity, existence, sufficiency, completeness } = result.edges.find(row => row.id === 'returns');
  assert.equal(clarity, 'clear');
  assert.equal(existence, 'observed-as-annotated');
  assert.equal(sufficiency.verdict, 'insufficient');
  assert.equal(completeness, 'mechanism-and-evidence-recorded');
  assert.equal(result.edges.find(row => row.id === 'clerks').confidence, 'inferred');
  assert.deepEqual(result.edges.find(row => row.id === 'evening-cut').supports[0].span, refs[8]);
  assert.equal(result.unresolved.find(row => row.id === 'gap').sign, null);
  assert.deepEqual(result.paths[0].weakest, ['gap']);
  assert.equal(result.paths[0].confidence, 'unresolved');
  assert.equal(result.paths[1].rival, true);
  assert.deepEqual(result.projections.map(({ kind, assumptions, downstreamUnresolved, status }) => [kind, assumptions, downstreamUnresolved, status]), [
    ['intended', ['desk can clear carts'], ['clerks', 'gap'], 'projected-not-observed'],
    ['unintended', ['staff hours are fixed'], ['evening-cut', 'access-gap'], 'projected-not-observed'],
  ]);
});
