import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { draftRegistryCrosswalk, inspectProtocolReadiness, pilotEligibility, provisionalOutline,
  synthesisFeasibility, titleScopeSketch } from '../../skills/research-review-protocol/scripts/check-protocol-readiness-and-registry-crosswalk.mjs';
import { previewRegistryAmendment } from '../../skills/research-review-protocol/scripts/check-scoping-chart-and-registry-amendment.mjs';

const bytes = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const sha = input => createHash('sha256').update(input).digest('hex');
const datedOn = '2025-03-01';

// All study, decision and date declarations below are fictional.
test('registry draft flags missing fields and separates proposed from declared confirmed dates', () => {
  const protocol = bytes({ picos: { population: 'Library patrons', intervention: 'Kiosk prompts',
    comparator: 'Usual menu', outcome: null, design: 'Parallel comparison' } });
  const list = bytes({ datedOn, declaredOwner: 'toy-owner', fields: ['population', 'intervention', 'comparator',
    'outcome', 'design', 'contact', 'plannedStart', 'plannedEnd'] });
  const plannedStart = { value: '2025-04-01', disposition: 'proposed', sourceRef: 'toy-schedule-note' };
  const plannedEnd = { value: '2025-08-01', disposition: 'owner-confirmed', declaredOwner: 'toy-owner', sourceRef: 'toy-end-declaration' };
  const first = draftRegistryCrosswalk(protocol, list, { plannedStart });
  assert.deepEqual(first.openFields, ['outcome', 'contact', 'plannedStart', 'plannedEnd']);
  assert.deepEqual(first.fields.filter(({ key }) => first.openFields.includes(key)).map(({ key, state, value }) => [key, state, value]), [
    ['outcome', 'unknown', null], ['contact', 'missing', null], ['plannedStart', 'unresolved', '2025-04-01'],
    ['plannedEnd', 'missing', null],
  ]);
  const second = draftRegistryCrosswalk(protocol, list, { plannedStart, plannedEnd });
  assert.deepEqual(second.fields.at(-2), first.fields.at(-2));
  assert.deepEqual(second.fields.at(-1), { key: 'plannedEnd', state: 'declared-confirmed', value: '2025-08-01',
    sourceRef: 'toy-end-declaration', disposition: 'owner-confirmed' });
  assert.deepEqual(second.fields[0], { key: 'population', state: 'mapped', value: 'Library patrons', sourceRef: sha(protocol) });
  assert.deepEqual(second.openFields, ['outcome', 'contact', 'plannedStart']);
  for (const output of [first, second]) {
    assert.equal(output.status, 'draft-incomplete');
    assert.equal(output.submitted, false);
    assert.equal(output.protocolSha256, sha(protocol));
    assert.equal(output.fieldListSha256, sha(list));
    assert.equal(output.datedOn, datedOn);
  }
  assert.equal(draftRegistryCrosswalk(protocol, list, { plannedStart,
    plannedEnd: { ...plannedEnd, declaredOwner: 'not-the-declared-owner' } }).fields.at(-1).state, 'unresolved');
});

test('outline remains provisional with zero or two supplied studies', () => {
  const topic = 'Library kiosk prompts';
  const studies = [
    { id: 'toy-a', title: 'Toy lobby comparison', supports: ['setting', 'findings'] },
    { id: 'toy-b', title: 'Toy branch comparison', supports: ['findings'] },
  ];
  const empty = provisionalOutline(topic);
  const populated = provisionalOutline(topic, studies);
  for (const output of [empty, populated]) {
    assert.equal(output.status, 'provisional');
    assert.equal(output.searchPerformed, false);
    assert.equal(output.topic, topic);
  }
  assert.deepEqual(empty.references, []);
  assert.deepEqual(empty.sections.map(row => row.studyIds), [[], [], []]);
  assert.deepEqual(empty.evidenceHoles, ['setting', 'findings', 'limitations']);
  assert.deepEqual(populated.references, studies.map(({ id, title }) => ({ id, title })));
  assert.deepEqual(populated.sections.map(row => row.studyIds), [['toy-a'], ['toy-a', 'toy-b'], []]);
  assert.deepEqual(populated.evidenceHoles, ['limitations']);
});

test('separate index logs preserve coverage while counting duplicate reports and linked studies once', () => {
  const comparisonKey = 'patrons|prompt-v-menu|task-completion|min-5|parallel';
  const first = { reportId: 'report-a', studyId: 'study-a', comparisonKey };
  const companion = { ...first, reportId: 'report-a-companion' };
  const unmatched = { reportId: 'report-b', studyId: 'study-b', comparisonKey: null };
  const source = (index, query, status, reports) => ({ index, query, datedOn, status, reports });
  const logs = [
    { kind: 'trial', searches: [source('toy-trials', 'kiosk AND prompt', 'searched', [first, companion])] },
    { kind: 'review', searches: [source('toy-reviews', 'kiosk AND summary', 'searched', [{ ...first }, unmatched]),
      source('toy-review-archive', 'kiosk', 'inaccessible', [])] },
  ];
  const result = synthesisFeasibility(logs, comparisonKey);
  assert.deepEqual(result.coverage, [
    { kind: 'trial', index: 'toy-trials', query: 'kiosk AND prompt', datedOn, status: 'searched', reportIds: ['report-a', 'report-a-companion'] },
    { kind: 'review', index: 'toy-reviews', query: 'kiosk AND summary', datedOn, status: 'searched', reportIds: ['report-a', 'report-b'] },
    { kind: 'review', index: 'toy-review-archive', query: 'kiosk', datedOn, status: 'inaccessible', reportIds: [] },
  ]);
  assert.equal(result.reportCount, 3);
  assert.equal(result.studyCount, 2);
  assert.deepEqual(result.comparableStudyIds, ['study-a']);
  assert.equal(result.coverageIncomplete, true);
  assert.equal(result.pooling, 'unsupported');
  assert.equal(result.evidenceAbsenceInferred, false);
  const conflict = structuredClone(logs);
  conflict[1].searches[0].reports[0].studyId = 'different-study';
  assert.throws(() => synthesisFeasibility(conflict, comparisonKey), /Conflicting duplicate report/);
});

test('existing registry preview preserves the field ID and ignores an unselected detail edit', () => {
  const registry = bytes({ schemaVersion: 1, categories: [{ id: 'outcomes', handoffs: ['extraction'],
    fields: [{ id: 'task-time', labels: { en: 'Task time' }, detail: 'Record seconds.' }] }] });
  const operation = { category: 'outcomes', fieldId: 'task-time' };
  const proposal = bytes({ schemaVersion: 1, locale: 'fr', operations: [
    { ...operation, id: 'add-label', kind: 'set-label', locale: 'fr', value: 'Temps de tâche' },
    { ...operation, id: 'edit-detail', kind: 'set-detail', value: 'Record minutes.' },
  ] });
  const selection = { registrySha256: sha(registry), proposalSha256: sha(proposal), selectedIds: ['add-label'] };
  const changed = Buffer.concat([registry, Buffer.from('\n')]);
  assert.deepEqual(previewRegistryAmendment(changed, proposal, selection), {
    status: 'renewed-review-required', beforeSha256: sha(changed), proposalSha256: sha(proposal),
  });
  const result = previewRegistryAmendment(registry, proposal, selection);
  assert.equal(result.status, 'preview');
  assert.equal(result.beforeSha256, sha(registry));
  assert.equal(result.afterSha256, sha(result.previewBytes));
  assert.notEqual(result.beforeSha256, result.afterSha256);
  assert.deepEqual(result.delta, [{ operationId: 'add-label', category: 'outcomes', fieldId: 'task-time',
    handoffsToRevisit: ['extraction'], property: 'labels.fr', before: null, after: 'Temps de tâche' }]);
  assert.deepEqual(JSON.parse(result.previewBytes).categories[0].fields, [
    { id: 'task-time', labels: { en: 'Task time', fr: 'Temps de tâche' }, detail: 'Record seconds.' },
  ]);
  assert.equal(sha(registry), selection.registrySha256);
});

test('stale protocol sign-off is rejected and adjudicated age limits are piloted at both boundaries', () => {
  const prior = { eligibility: [{ id: 'E1', type: 'min-age', value: 66 }, { id: 'E2', type: 'max-age', value: 65 },
    { id: 'E3', type: 'comparator', value: 'usual-menu' }, { id: 'E4', type: 'comparator', value: 'usual-menu' }] };
  const priorBytes = bytes(prior);
  const current = { ...prior, extraction: { id: 'session-count', required: true }, bias: { id: 'missing-logs' } };
  const currentBytes = bytes(current);
  const stale = { protocolSha256: sha(priorBytes) };
  const check = inspectProtocolReadiness(currentBytes, stale);
  assert.deepEqual(check.signoff, { declaredSha256: sha(priorBytes), state: 'stale' });
  assert.equal(check.protocolSha256, sha(currentBytes));
  assert.notEqual(check.protocolSha256, check.signoff.declaredSha256);
  assert.equal(check.screeningAuthorized, false);
  assert.deepEqual(check.issues, [
    { code: 'duplicate-clause', ids: ['E3', 'E4'] }, { code: 'contradictory-age-bounds', ids: ['E1', 'E2'] },
    { code: 'missing-required-extraction-definition' }, { code: 'missing-bias-appraisal-rule' },
  ]);
  assert.throws(() => pilotEligibility(currentBytes, []), /Resolve protocol issues/);
  const competing = bytes({ ...current, eligibility: [...current.eligibility, { id: 'E5', type: 'min-age', value: 18 }] });
  assert(inspectProtocolReadiness(competing).issues.some(issue =>
    issue.code === 'competing-clauses' && issue.ids.join('/') === 'E1/E5'));
  const adjudicated = bytes({
    eligibility: [{ ...prior.eligibility[0], value: 18 }, ...prior.eligibility.slice(1, 3)],
    extraction: { ...current.extraction, instruction: 'Record the reported session count with a locator; mark unreported counts unknown.' },
    bias: { ...current.bias, appraisalRule: 'If missing-log handling is unstated, record unclear.' },
    adjudication: { datedOn, fromSha256: sha(currentBytes), reason: 'Restore the intended adult lower bound; retire redundant E4.' },
  });
  assert.deepEqual(inspectProtocolReadiness(adjudicated, stale).issues, []);
  assert.equal(inspectProtocolReadiness(adjudicated, stale).signoff.state, 'stale');
  const matching = inspectProtocolReadiness(adjudicated, { protocolSha256: sha(adjudicated) });
  assert.equal(matching.signoff.state, 'matching-declaration-only');
  assert.equal(matching.screeningAuthorized, false);
  assert.deepEqual(pilotEligibility(adjudicated, [
    { id: 'below', age: 17, comparator: 'usual-menu' }, { id: 'lower', age: 18, comparator: 'usual-menu' },
    { id: 'upper', age: 65, comparator: 'usual-menu' }, { id: 'above', age: 66, comparator: 'usual-menu' },
    { id: 'unknown-comparator', age: 18 }, { id: 'other-comparator', age: 18, comparator: 'no-menu' },
  ]), [
    { id: 'below', decision: 'exclude', failedIds: ['E1'], unknownIds: [] },
    { id: 'lower', decision: 'include', failedIds: [], unknownIds: [] },
    { id: 'upper', decision: 'include', failedIds: [], unknownIds: [] },
    { id: 'above', decision: 'exclude', failedIds: ['E2'], unknownIds: [] },
    { id: 'unknown-comparator', decision: 'unknown', failedIds: [], unknownIds: ['E3'] },
    { id: 'other-comparator', decision: 'exclude', failedIds: ['E3'], unknownIds: [] },
  ]);
});

test('title-only sketch anchors literal spans but cannot serve as a screening protocol', () => {
  const title = 'Exercise for insomnia in adults';
  const sketch = titleScopeSketch(title);
  assert.equal(sketch.status, 'title-only-draft');
  assert.equal(sketch.screeningAuthorized, false);
  assert.deepEqual(sketch.fields, { population: { value: 'adults', span: [25, 31] },
    intervention: { value: 'Exercise', span: [0, 8] }, comparator: null, outcome: null, design: null,
    condition: { value: 'insomnia', span: [13, 21] } });
  for (const field of Object.values(sketch.fields)) if (field) assert.equal(title.slice(...field.span), field.value);
  assert(Object.values(titleScopeSketch('Kiosk usage notes').fields).every(value => value === null));
});
