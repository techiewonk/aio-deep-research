import assert from 'node:assert/strict';
import test from 'node:test';
import { buildExplorationPlan as build } from '../../../skills/research-topic-exploration/scripts/check-bounded-exploration-plan.mjs';

const held = (id, text) => ({ id, revision: 'r1', access: 'held', text });
const scopePin = ({ id, revision }) => ({ id, revision });
const pin = (record, line = 1) => ({ ...scopePin(record), line, quote: record.text.split('\n')[line - 1] });
const grid = (id, indexes) => ({ id, concepts: ['paper puzzles'], translations: indexes.map(index => ({
  index, query: 'paper puzzles', language: 'en', kind: 'native',
})) });
const attempt = (index, status, rows = [], reason) => ({ index, query: 'paper puzzles', status, rows, reason });

test('writing angles require exact held quotations and keep a failed snippet retrieval provisional', () => {
  const boxes = held('box-log', 'The display box ran out twice.');
  const symbols = held('symbol-sheet', 'Each bend carries a square symbol.');
  const lead = { id: 'margin-card', revision: 'r2', access: 'snippet', snippet: 'An extra-wide margin was used.' };
  const retrieval = { id: 'margin-check', source: scopePin(lead), status: 'failed', reason: 'No copy in the supplied catalogue export' };
  const angle = (id, claim, rationale, extra) => ({ id, claim, rationale, ...extra });
  const angles = [
    angle('stock', 'Plan spare display copies.', 'The log shows two stockouts.', { passages: [pin(boxes)] }),
    angle('shape', 'Locate navigational symbols at bends.', 'The sheet pins symbol placement.', { passages: [pin(symbols)] }),
    angle('margin', 'Investigate the role of margins.', 'Only a catalogue lead is held.', { lead: scopePin(lead), retrievalId: retrieval.id }),
  ];
  const input = { records: [boxes, symbols, lead], angles: { angles, retrievals: [retrieval] } };
  const result = build(input).angles;
  assert.deepEqual(result.map(row => row.status), ['supported-in-dossier', 'supported-in-dossier', 'provisional']);
  assert.notEqual(result[0].claim, result[1].claim);
  assert.deepEqual(result.slice(0, 2).map(row => row.passages[0]), [pin(boxes), pin(symbols)]);
  assert.deepEqual(result[2].lead, { ...scopePin(lead), snippet: lead.snippet });
  assert.deepEqual(result[2].retrieval, retrieval);
  assert.deepEqual(result[2].passages, []);
  const bad = structuredClone(input);
  bad.angles.angles[1].passages[0].quote += '!';
  assert.throws(() => build(bad), /exact held line/);
  bad.angles.angles[1].passages[0] = pin(symbols);
  bad.angles.retrievals[0].source.revision = 'old';
  assert.throws(() => build(bad), /matching recorded retrieval failure/);
});

test('bounded field decision retains unknowns and spends queries against the recorded cap', () => {
  const dimensions = ['opportunity', 'barrier', 'maturity', 'activity', 'tractability'];
  const records = [
    held('tabs', 'Compare tab positions.\nOnly cream stock is held.\nMatched sheets exist.\nTwo designs this month.\nTwo kits are held and permitted.'),
    held('slips', 'Compare clue order.\nAn extra slot is required.\nMockups only.\nOne revision this month.'),
    held('folds', 'Compare hinge placements.\nThe press is booked.\nDraft layouts exist.\nOne layout this month.\nThe press is not available.'),
  ];
  const reports = records.map((record, n) => ({ id: record.id,
    assessments: Object.fromEntries(dimensions.map((dimension, i) => {
      if (n === 1 && dimension === 'tractability') return [dimension, { reason: 'No matched set recorded' }];
      const citation = pin(record, i + 1);
      return [dimension, { value: i === 4 ? (n === 0 ? 'ready-now' : 'not-ready') : citation.quote, citation, reason: citation.quote }];
    })),
  }));
  const landscape = { reports, budget: 3, grid: grid('field-checks', ['stock', 'designs', 'catalogue']),
    attempts: [attempt('stock', 'held'), attempt('designs', 'held'), attempt('catalogue', 'unsearched', [], 'Not needed for inventory')],
    nextQuery: { query: 'old clue slips', expectedInformation: 'Prototype history', mayUpdate: ['maturity'],
      reason: 'Catalogue dates cannot supply a matched set or change the access snapshot.' },
  };
  for (const count of [2, 3]) {
    const output = build({ records, landscape: { ...landscape, reports: reports.slice(0, count) } }).landscape;
    assert.equal(output.rows.length, count);
    assert.deepEqual(output.rows.map(row => Object.keys(row.assessments)), Array(count).fill(dimensions));
    assert.deepEqual(output.rows[1].assessments.tractability, { status: 'unknown', value: null, reason: 'No matched set recorded' });
    assert.ok(output.rows.every(row => Object.values(row.assessments).every(cell => cell.status === 'unknown' || cell.citation.quote)));
    assert.equal(output.choice, 'tabs');
    assert.deepEqual(output.budget, { cap: 3, spent: 2, remaining: 1 });
    assert.deepEqual(output.nextQuery, { ...landscape.nextQuery, choiceUnchanged: true, stop: 'choice-invariant' });
  }
  const stillRelevant = { ...landscape, budget: 2, nextQuery: { ...landscape.nextQuery, mayUpdate: ['tractability'] } };
  assert.equal(build({ records, landscape: stillRelevant }).landscape.nextQuery.stop, 'budget-exhausted');
  assert.throws(() => build({ records, landscape: { ...landscape, budget: 1 } }), /budget/);
});

function reviewFixture() {
  const reviewed = (id, definition, status, category, mergedInto) => ({ id, definition, status, category, mergedInto, reviewId: `review-${id}` });
  const fields = [reviewed('position', 'Physical position of a cue', 'approved', 'layout'),
    reviewed('location', 'Place on the sheet where a cue sits', 'merged', 'layout', 'position'),
    reviewed('timing', 'Elapsed or sequential placement', 'unresolved', 'uncertain')];
  const register = { revision: 'fields-r2', fields, reviews: fields.map(field => ({
    id: field.reviewId, fieldId: field.id, registerRevision: 'fields-r2', reviewer: 'fictional-reviewer', decision: field.status,
    reason: { approved: 'Use the canonical term', merged: 'Definitions refer to the same measure', unresolved: 'Timing unit unclear' }[field.status],
    mergedInto: field.mergedInto,
  })) };
  const subtopics = ['edge-cues', 'inset-cues', 'fold-line'].map(id => ({ id, revision: 'r1', status: 'approved', reviewId: `approve-${id}` }));
  const worklist = { revision: 'work-r3', registerRevision: register.revision, items: subtopics.map((topic, i) => ({
    id: `search-${topic.id}`, topic: scopePin(topic), fieldIds: ['position'], scope: `Held papers about ${topic.id}`,
    quota: i === 1 ? 3 : 2, criterion: 'Distinct layout trials with checked sheets',
  })) };
  return { register, worklist, subtopics };
}

test('reviewed field history and approved-only worklist feed the per-topic depth ledger', () => {
  const review = reviewFixture();
  const draft = structuredClone(review);
  draft.subtopics[0].status = 'proposed';
  assert.throws(() => build({ review: draft }), /reviewed scope/);
  for (const id of ['location', 'timing']) {
    const invalid = structuredClone(review);
    invalid.worklist.items[0].fieldIds.push(id);
    assert.throws(() => build({ review: invalid }), /only approved fields/);
  }
  const badVersion = structuredClone(review);
  badVersion.worklist.registerRevision = 'fields-r1';
  assert.throws(() => build({ review: badVersion }), /field-register revision/);
  const native = (nativeId, identity) => ({ nativeId, identity, version: 'r1' });
  const qualify = (index, nativeId, studyId) => ({ index, nativeId, studyId, reason: 'Checked qualifying trial sheet' });
  const depth = review.worklist.items.map((item, i) => ({ itemId: item.id,
    grid: grid(`checks-${i}`, ['bulletin', 'cabinet']), attempts: [
      attempt('bulletin', 'held', i === 0 ? [native('B1', 'trial-1'), native('B2', 'trial-2')] : [native('B1', 'trial-1')]),
      i === 0 ? attempt('cabinet', 'held', [native('C1', 'trial-1')]) : i === 1
        ? attempt('cabinet', 'partial', [], 'Second folder missing') : attempt('cabinet', 'held'),
    ], remainingScope: ['Other indexes outside plan', 'Missing second folder', 'One short; planned branches spent'][i],
    qualifications: i === 0 ? [qualify('bulletin', 'B1', 'trial-1'), qualify('cabinet', 'C1', 'trial-1'), qualify('bulletin', 'B2', 'trial-2')]
      : [qualify('bulletin', 'B1', 'trial-1')],
  }));
  const output = build({ review, depth });
  assert.deepEqual(output.review.register, review.register);
  assert.deepEqual(output.review.worklist.items[0], { ...review.worklist.items[0], registerRevision: 'fields-r2' });
  assert.deepEqual(output.depth.rows.map(row => [row.topic.id, row.quota, row.observed, row.stop, row.shortfall]), [
    ['edge-cues', 2, 2, 'quota-met', 0], ['inset-cues', 3, 1, 'partial-coverage', 2], ['fold-line', 2, 1, 'recorded-plan-exhausted', 1],
  ]);
  assert.equal(output.depth.rows[0].qualifying[0].reports.length, 2);
  assert.equal(output.depth.rows[1].receipt.coverage[1].reason, 'Second folder missing');
  assert.equal(output.depth.worklistRevision, 'work-r3');
  assert.equal(output.depth.exhaustive, false);
  const inconsistent = structuredClone(depth);
  inconsistent[0].qualifications[1].studyId = 'incorrect-split';
  assert.throws(() => build({ review, depth: inconsistent }), /disagree on a reviewed identity/);
});

test('exploration brief keeps Spanish scope and recorded access limits while reopening only the dependent question', () => {
  const primary = held('local-sheet', 'La primera pista está a la izquierda.');
  const secondary = { id: 'followup-sheet', revision: 'r1', access: 'unsupplied', accessLimit: 'No se facilitó el cuaderno.' };
  const cards = [{ id: 'local', revision: 'r1', limit: 'Solo la hoja inventariada.' },
    { id: 'followup', revision: 'r2', previousRevision: 'r1', limit: 'No se permite consultar el cuaderno.' }];
  const scope = (id, text, constraintId, record) => ({ id, revision: 'r1', text, constraintIds: [constraintId], requiredEvidence: [scopePin(record)] });
  const direction = scope('direction', 'Mejorar un rompecabezas de papel.', 'local', primary);
  const first = { ...scope('first', '¿Dónde se busca la primera pista?', 'local', primary), role: 'primary' };
  const second = { ...scope('second', '¿Qué ocurre tras un giro incorrecto?', 'followup', secondary), role: 'secondary' };
  const confirm = (scope, card) => ({ id: `confirm-${scope.id}`, scopeId: scope.id, revision: scope.revision,
    reviewer: 'fictional-reviewer', constraints: [scopePin(card)], evidence: scope.requiredEvidence });
  const confirmation = { revision: 'brief-r2', language: 'es', motivation: 'Facilitar la búsqueda de pistas.', direction,
    questions: [first, second], constraints: cards, evidence: [scopePin(primary), scopePin(secondary)],
    confirmations: [confirm(direction, cards[0]), confirm(first, cards[0])],
  };
  const records = [primary, secondary];
  const stable = [cards[0], { ...cards[1], revision: 'r1', previousRevision: undefined }];
  const old = build({ records, confirmation: { ...confirmation, constraints: stable } }).confirmation;
  assert.deepEqual(old.questions.map(row => row.status), ['confirmed', 'provisional']);
  const current = build({ records, confirmation }).confirmation;
  assert.equal(current.language, 'es');
  assert.equal(current.questions[1].text, second.text);
  assert.deepEqual(current.constraints, cards);
  assert.equal(current.evidence[1].accessLimit, secondary.accessLimit);
  assert.equal(current.direction.status, 'confirmed');
  assert.deepEqual(current.questions.map(row => [row.status, row.changedConstraints]), [['confirmed', []], ['reopened', ['followup']]]);
  assert.deepEqual(current.advancement, [scopePin(first)]);
  // A stale confirmation does not survive the access revision, and a new
  // recorded confirmation alone does not make unsupplied evidence available.
  for (const [card, status] of [[stable[1], 'reopened'], [cards[1], 'blocked']]) {
    const historical = confirm(second, card);
    const variant = build({ records, confirmation: { ...confirmation,
      confirmations: [...confirmation.confirmations, historical] } }).confirmation;
    assert.equal(variant.evidence.length, 2);
    assert.equal(variant.questions[1].status, status);
    assert.deepEqual(variant.questions[1].confirmationHistory, [historical]);
    assert.deepEqual(variant.advancement, [scopePin(first)]);
  }
  const nowHeld = { ...held(secondary.id, 'El giro lleva a una casilla vacía.'), revision: 'r2' };
  const changedScope = { ...second, revision: 'r2', requiredEvidence: [scopePin(nowHeld)] };
  const reevaluate = card => build({ records: [primary, nowHeld], confirmation: { ...confirmation, revision: `brief-${card.revision}`,
    constraints: [cards[0], card], evidence: [scopePin(primary), scopePin(nowHeld)], questions: [first, changedScope],
    confirmations: [...confirmation.confirmations, confirm(changedScope, card)] } }).confirmation;
  const permitted = { id: 'followup', revision: 'r3', previousRevision: 'r2', limit: 'Se permite usar la nota facilitada.' };
  assert.deepEqual(reevaluate(permitted).advancement, [scopePin(first), scopePin(changedScope)]);
  const noPermission = reevaluate({ ...permitted, revision: 'r4', previousRevision: 'r3',
    limit: 'Se conserva la nota, pero no se permite usarla.', blocksAdvancement: true });
  assert.equal(noPermission.questions[1].status, 'blocked');
  assert.deepEqual(noPermission.advancement, [scopePin(first)]);
});

const search = (id, hits, status = 'held', reason) => ({ id, status, hits, reason });
const check = (id, query = 'layout') => ({ id, query });
const cell = (method, setting, id, hits) => ({ method, setting, plan: [check(id)],
  attempts: hits === undefined ? [] : [search(id, hits)], unsearchedReason: 'Search queued' });
const occupant = (record, studyId = record.id, quality = 'strong', format = 'sheet') => ({ studyId, quality,
  citation: pin(record), attributes: { format } });

test('method-by-setting grid preserves cited, excluded, unsearched and searched-empty cells', () => {
  const source = held('grid-layout', 'The booklet uses a notch beside the turn.');
  const base = { revision: 'grid-r1', methods: ['notch', 'fold'], settings: ['booklet', 'card'], cells: [
    cell('notch', 'booklet', 'base-1', [occupant(source)]), cell('notch', 'card', 'base-2', []),
    cell('fold', 'booklet', 'base-3'), { method: 'fold', setting: 'card', exclusion: { rule: 'flat-only', reason: 'Cards cannot fold' } },
  ] };
  const { current } = build({ records: [source], coverage: { base } }).coverage;
  assert.deepEqual(current.rows.map(row => row.state), ['occupied', 'searched-empty', 'unsearched', 'excluded']);
  assert.deepEqual(current.rows[0].occupants[0].reports[0].citation, pin(source));
  assert.equal(current.rows[1].checks[0].status, 'held');
  assert.equal(current.rows[2].reason, 'Search queued');
  assert.equal(current.rows[3].exclusion.rule, 'flat-only');
  assert.equal(current.eligible, 3);
  const partial = structuredClone(base);
  partial.cells[1].attempts[0] = search('base-2', [], 'partial', 'Second drawer missing');
  const alternate = build({ records: [source], coverage: { base: partial } }).coverage.current;
  assert.equal(alternate.rows[1].state, 'incomplete');
  assert.deepEqual(alternate.gaps, []);
});

test('coverage separates weak and dependent reports, resolves a synonym and independently retests the retained blank', () => {
  const [weak, twinsA, twinsB, strong, alias, booklet] = [
    held('weak', 'A sketch marks the corner.'), held('twin-a', 'Trial 3 used tabs.'), held('twin-b', 'Trial 3 notes also describe tabs.'),
    held('strong', 'Three sets have edge markers.'), held('alias', 'Panel arrangement was used on loose leaves.'),
    held('booklet', 'Two booklet folds mark turns.'),
  ];
  const base = { revision: 'coverage-r1', methods: ['arrangement', 'fold'], settings: ['desk', 'leaflet', 'home'],
    assumptions: { format: ['sheet'] }, cells: [
      cell('arrangement', 'desk', 'q1', [occupant(weak, 'sketch', 'weak')]), cell('arrangement', 'leaflet', 'q2', []),
      cell('arrangement', 'home', 'q3', [occupant(twinsA, 'trial-3'), occupant(twinsB, 'trial-3')]),
      cell('fold', 'desk', 'q4', [occupant(strong)]), cell('fold', 'leaflet', 'q5'), cell('fold', 'home', 'q6', []),
    ] };
  const aliasReplay = { revision: 'coverage-r2', checks: [{ method: 'arrangement', setting: 'leaflet',
    check: { ...check('q2-alias', 'panel arrangement'), aliasOf: 'q2' }, attempt: search('q2-alias', [occupant(alias)]) }] };
  const retest = { revision: 'coverage-r3', method: 'fold', setting: 'home', assumption: 'format', addValue: 'booklet',
    reason: 'Check for booklet-format examples separately', cell: cell('fold', 'home', 'q6-relaxed', [occupant(booklet, 'booklet-trial', 'strong', 'booklet')]) };
  const records = [weak, twinsA, twinsB, strong, alias, booklet];
  // The six-cell case can also include two bounded empty cells before the assumption retest.
  const allChecked = structuredClone(base);
  allChecked.cells[4].attempts.push(search('q5', []));
  const twoBlanks = build({ records, coverage: { base: allChecked, aliasReplay } }).coverage.current;
  assert.equal(twoBlanks.gaps.length, 2);
  assert.deepEqual([twoBlanks.occupied, twoBlanks.eligible], [4, 6]);
  const { original, current, resolved, relaxation } = build({ records, coverage: { base, aliasReplay, retest } }).coverage;
  assert.deepEqual(original.gaps, [{ method: 'arrangement', setting: 'leaflet' }, { method: 'fold', setting: 'home' }]);
  assert.deepEqual([current.occupied, current.eligible], [4, 6]);
  assert.equal(current.rows[0].quality, 'weak');
  assert.equal(current.rows[2].occupants.length, 1);
  assert.equal(current.rows[2].occupants[0].dependent, true);
  assert.deepEqual(current.rows[2].occupants[0].reports.map(report => report.citation), [pin(twinsA), pin(twinsB)]);
  assert.deepEqual(resolved, [{ method: 'arrangement', setting: 'leaflet' }]);
  assert.deepEqual(current.gaps, [{ method: 'fold', setting: 'home' }]);
  assert.equal(current.rows[1].occupants[0].reports[0].checkIds[0], 'q2-alias');
  assert.equal(relaxation.from, 'searched-empty');
  assert.equal(relaxation.to, 'occupied');
  assert.deepEqual(current.assumptions, { format: ['sheet'] });
  assert.deepEqual(relaxation.replay.assumptions, { format: ['sheet', 'booklet'] });
  assert.deepEqual(relaxation.replay.gaps, []);
  const reused = { ...retest, cell: cell('fold', 'home', 'q6', [occupant(booklet)]) };
  assert.throws(() => build({ records, coverage: { base, aliasReplay, retest: reused } }), /separate search plan/);
});

test('activity reports growing count and falling share within comparable held windows only', () => {
  const a = held('post-early', 'The corner includes a short arrow.');
  const b = held('post-late', 'A turn mark sits below the title.');
  const window = (start, end, matches, denominator, source) => ({ start, end, matches, denominator,
    indexes: ['bulletin'], eligibility: 'held paper puzzle notices', deduplication: 'distinct notice',
    representatives: [{ ...pin(source), reason: 'Describes a navigation mark' }],
  });
  const windows = [window('2026-04-01', '2026-04-29', 2, 10, a), window('2026-05-01', '2026-05-29', 4, 40, b)];
  const activity = { windows, index: 'bulletin', expectedIndexes: ['bulletin', 'gazette'] };
  const records = [a, b];
  const output = build({ records, activity }).activity;
  assert.equal(output.comparable, true);
  assert.deepEqual(output.observed.map(row => [row.matches, row.denominator, row.share]), [[2, 10, 0.2], [4, 40, 0.1]]);
  assert.deepEqual(output.change, { count: 2, percentagePoints: -10 });
  assert.deepEqual(output.observed.map(row => row.representatives[0]), windows.map(row => row.representatives[0]));
  assert.deepEqual(output.coverageLimits, [{ index: 'gazette', status: 'unobserved' }]);
  const incompatible = build({ records, activity: { ...activity, windows: [windows[0], { ...windows[1], deduplication: 'raw notices' }] } }).activity;
  assert.equal(incompatible.comparable, false);
  assert.equal(incompatible.change, null);
});
