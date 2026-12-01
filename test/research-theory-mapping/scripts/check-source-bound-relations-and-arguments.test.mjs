import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reconstructArgument, reviewRelations } from '../../../skills/research-theory-mapping/scripts/check-source-bound-relations-and-arguments.mjs';
import * as legacy from '../../../skills/research-theory-mapping/scripts/check-source-bound-relations-and-arguments.mjs';

test('the released import path exposes exactly the canonical relation and argument functions', () => {
  assert.deepEqual({ ...legacy }, { reconstructArgument, reviewRelations });
});

const passages = {
  hardware: 'A bank is a row of drawers in the cabinet.',
  money: 'A bank is a lender in this fictional town.',
  timing: 'The cabinet and lender appeared in the same inventory; any influence is unknown.',
  endpoint1: 'The cabinet had three drawers.',
  endpoint2: 'The lender was listed twice.',
  link1: 'The cabinet and lender appeared together in the inventory.',
  link2: 'A second write-up summarized the same cabinet and lender entries.',
  argument: 'The latch is engaged. So the drawer is secure.',
  specialist: 'In this mock glossary, secure may mean held in place or protected against access.',
  association: 'The cabinet and lender were recorded together in the winter inventory; neither is a component of the other, and no influence was assessed.',
  coMention: 'The inventory preface lists a cabinet and thanks a lender.',
  placeA: 'The east map labels a stop Oak Crossing.',
  placeB: 'The west index labels a district Oak Crossings.',
  placeLink: 'The index mentions a possible route between Oak Crossing and Oak Crossings, but the route is unconfirmed.',
};
const sources = Object.entries(passages).map(([sourceId, passage], i) => ({
  sourceId, revision: 'synthetic-v1', locator: `fixture ¶${i + 1}`, passage,
}));
const refs = (...ids) => ids.map(sourceId => ({ sourceId, quote: passages[sourceId] }));
const cited = (...ids) => ids.map(id => {
  const { passage, ...source } = sources.find(row => row.sourceId === id);
  return { ...source, quote: passage };
});
const report = (id, target, cohort, sourceId, stance = 'ambiguous') => ({
  id, target: target === 'link' ? 'link' : { endpointId: target }, stance, cohort, refs: refs(sourceId),
});

function relationFixture() {
  return {
    sources,
    entities: [
      { id: 'drawers', label: 'bank', kind: 'hardware', refs: refs('hardware') },
      { id: 'lender', label: 'bank', kind: 'institution', refs: refs('money') },
      { id: 'cabinet', label: 'cabinet', kind: 'furniture', refs: refs('hardware') },
    ],
    aliases: [{ id: 'bank-merge', subject: 'drawers', object: 'lender', revisions: [
      { status: 'proposed', reason: 'Matching word; identity not established.', refs: refs('hardware', 'money') },
      { status: 'rejected', reason: 'Different source definitions and referents.', refs: refs('hardware', 'money') },
    ] }],
    relations: [
      { id: 'composition', subject: 'drawers', object: 'cabinet', type: 'part-of', scope: 'cabinet description',
        decision: 'approved', reason: 'The drawers are in the cabinet as described.', reports: [report('description', 'link', null, 'hardware', 'supports')] },
      { id: 'influence', subject: 'cabinet', object: 'lender', type: 'causes', scope: 'inventory only',
        decision: 'unresolved', reason: 'Co-mention does not identify a causal direction or mechanism.', reports: [
          report('count', 'cabinet', 'inventory-a', 'endpoint1'),
          report('listing', 'lender', 'inventory-a', 'endpoint2'),
          report('original', 'link', 'inventory-a', 'link1'),
          report('summary', 'link', 'inventory-a', 'link2'),
          report('ambiguity', 'link', null, 'timing'),
        ] },
    ],
  };
}

function assertRelationConsolidated(output) {
  const influence = output.review.find(row => row.id === 'influence');
  assert.equal(influence.status, 'unresolved');
  assert.deepEqual(influence.evidence.slice(0, 2).map(({ id, directness }) => [id, directness]), [
    ['count', 'indirect'], ['listing', 'indirect'],
  ]);
  assert.deepEqual(influence.cohortGroups, [{ cohort: 'inventory-a', reportIds: ['original', 'summary'], dependent: true }]);
  assert.ok(!output.asserted.some(row => row.id === 'influence'));
}

function argumentFixture() {
  return {
    sources,
    logic: { antecedent: 'engaged', consequent: 'secure', premise: 'engaged', conclusion: 'secure' },
    reading: { text: 'If a latch is engaged, the drawer is secure.', scope: 'drawer example only', refs: refs('argument') },
    objection: { text: 'Secure could mean protected against access, not merely held closed.' },
    reply: { text: 'Restrict secure to held closed, which still requires checking the latch.' },
    counterexample: { text: 'Imagine an engaged but broken latch that does not hold the drawer closed.' },
    specialistChecks: [{ date: '2026-01-06', scope: 'mock glossary definition only', query: 'secure',
      result: 'The local entry offers two senses and does not settle this reading.', refs: refs('specialist') }],
  };
}

function assertArgumentConsolidated(output) {
  assert.deepEqual(output.inferredPremise.citations, cited('argument'));
  assert.equal(output.inferredPremise.status, 'contested-reconstruction');
  assert.equal(output.counterexample.status, 'hypothetical');
  assert.equal(output.objection.status, 'interpretive-objection');
  assert.deepEqual(output.entailment, { status: 'entailed', countermodel: null });
  assert.equal(output.soundness, 'not-established');
}

test('F1 b251c8 original: polysemy, rejected merge and history; consolidated: evidence grouping and assertion gate', () => {
  const output = reviewRelations(relationFixture());
  assert.deepEqual(output.entities.filter(row => row.label === 'bank'), [
    { id: 'drawers', label: 'bank', kind: 'hardware', citations: cited('hardware') },
    { id: 'lender', label: 'bank', kind: 'institution', citations: cited('money') },
  ]);
  const [alias] = output.aliasHistory;
  assert.deepEqual([alias.subject, alias.object, alias.status], ['drawers', 'lender', 'rejected']);
  assert.deepEqual(alias.history.map(row => [row.revision, row.status, row.citations]), [
    [1, 'proposed', cited('hardware', 'money')], [2, 'rejected', cited('hardware', 'money')],
  ]);
  assertRelationConsolidated(output);
});

test('F1 dd655b original: reviewed part-of and located unresolved cause; consolidated: evidence grouping and assertion gate', () => {
  const output = reviewRelations(relationFixture());
  const [part, cause] = output.review;
  assert.deepEqual([part.type, part.status, part.direction], ['part-of', 'reviewed', 'subject-to-object']);
  assert.deepEqual(part.evidence[0].citations, cited('hardware'));
  assert.deepEqual([cause.type, cause.status], ['causes', 'unresolved']);
  assert.deepEqual(cause.evidence.at(-1).citations, cited('timing'));
  assert.deepEqual(output.asserted.map(row => row.id), ['composition']);
  assertRelationConsolidated(output);
});

test('F1 4a0334 original: entailment independent of dated scoped reading checks; consolidated: cited reconstruction and objection', () => {
  const fixture = argumentFixture();
  const output = reconstructArgument(fixture);
  assert.deepEqual(output.specialistChecks, [{ date: '2026-01-06', scope: 'mock glossary definition only', query: 'secure',
    result: fixture.specialistChecks[0].result, citations: cited('specialist'), status: 'synthetic-check-record' }]);
  assert.equal(output.externalVerification, 'open');
  assert.deepEqual(output.formalization, fixture.logic);
  const unchecked = reconstructArgument({ ...fixture, specialistChecks: [] });
  assert.deepEqual(unchecked.specialistChecks, []);
  assert.equal(unchecked.externalVerification, 'open');
  assertArgumentConsolidated(output);
  const reversed = reconstructArgument({ ...fixture, logic: { ...fixture.logic, premise: 'secure', conclusion: 'engaged' } });
  assert.deepEqual(reversed.entailment, { status: 'not-entailed', countermodel: { engaged: false, secure: true } });
  assert.deepEqual(reversed.inferredPremise, output.inferredPremise);
});

test('F1 59b700 original: located implicit premise and nonfactual counterexample, objection, and reply; consolidated: conditional entailment', () => {
  const fixture = argumentFixture();
  const output = reconstructArgument(fixture);
  assert.equal(output.inferredPremise.text, fixture.reading.text);
  assert.notEqual(output.inferredPremise.text, output.inferredPremise.citations[0].quote);
  assert.equal(output.inferredPremise.scope, 'drawer example only');
  assert.deepEqual(output.reply, { text: fixture.reply.text, status: 'proposed-reply' });
  assert.equal(output.objection.text, fixture.objection.text);
  assert.equal(output.counterexample.text, fixture.counterexample.text);
  assertArgumentConsolidated(output);
  assert.throws(() => reconstructArgument({ ...fixture, reading: { ...fixture.reading, refs: [{ sourceId: 'argument', quote: 'invented' }] } }), /quote not found/);
  assert.throws(() => reconstructArgument({ ...fixture, specialistChecks: [{ ...fixture.specialistChecks[0], date: '2026-02-30' }] }), /dated scoped/);
});

function addCabinetLenderRelation(fixture, { id, type, decision, reason, reports }) {
  fixture.relations.push({ id, subject: 'cabinet', object: 'lender', type, scope: 'winter inventory only', decision, reason, reports });
}

test('F2 125960 original: scoped association, rejected type alternatives and cause unknown; consolidated: evidence grouping and assertion gate', () => {
  const fixture = relationFixture();
  addCabinetLenderRelation(fixture, { id: 'co-listed', type: 'association', decision: 'approved', reason: 'The passage reports co-listing only.',
    reports: [report('inventory', 'link', 'winter', 'association', 'supports')] });
  addCabinetLenderRelation(fixture, { id: 'component-reading', type: 'part-of', decision: 'rejected', reason: 'The passage explicitly denies the component relation.',
    reports: [report('inventory', 'link', 'winter', 'association', 'rejects')] });
  addCabinetLenderRelation(fixture, { id: 'causal-reading', type: 'causes', decision: 'rejected', reason: 'Reject typing the observed co-listing as causal; actual influence remains unknown.',
    reports: [report('inventory', 'link', 'winter', 'association', 'ambiguous')] });
  const output = reviewRelations(fixture);
  const rows = output.review.slice(-3);
  assert.deepEqual(rows.map(({ type, direction, status, scope }) => [type, direction, status, scope]), [
    ['association', 'undirected', 'reviewed', 'winter inventory only'],
    ['part-of', 'subject-to-object', 'rejected', 'winter inventory only'],
    ['causes', 'subject-to-object', 'rejected', 'winter inventory only'],
  ]);
  for (const row of rows) assert.deepEqual(row.evidence[0].citations, cited('association'));
  assert.deepEqual(output.asserted.map(row => row.id), ['composition', 'co-listed']);
  assertRelationConsolidated(output);
});

test('F2 25937e original: co-mention stays reviewable and exports no unapproved relationship; consolidated: evidence grouping and assertion gate', () => {
  const fixture = relationFixture();
  const reports = [report('preface', 'link', null, 'coMention')];
  addCabinetLenderRelation(fixture, { id: 'mention-association', type: 'association', decision: 'unresolved', reason: 'Co-mention in a preface only.', reports });
  addCabinetLenderRelation(fixture, { id: 'mention-cause', type: 'causes', decision: 'unresolved', reason: 'The preface makes no causal assertion.', reports });
  const output = reviewRelations(fixture);
  assert.deepEqual(output.review.slice(-2).map(({ type, status, evidence }) => [type, status, evidence[0].citations]), [
    ['association', 'unresolved', cited('coMention')], ['causes', 'unresolved', cited('coMention')],
  ]);
  assert.deepEqual(output.asserted.map(row => row.id), ['composition']);
  assertRelationConsolidated(output);
  // An approval with no direct supporting evidence does not change the export.
  fixture.relations.at(-2).decision = 'approved';
  fixture.relations.at(-1).decision = 'approved';
  fixture.relations.at(-1).reports = [{ ...reports[0], stance: 'supports' }];
  assert.deepEqual(reviewRelations(fixture).asserted.map(row => row.id), ['composition']);
});

test('F2 65c3b9 original: located endpoint reports are indirect and same-cohort link reports are dependent; consolidated: cause excluded', () => {
  const fixture = relationFixture();
  const output = reviewRelations(fixture);
  const rows = output.review.find(row => row.id === 'influence').evidence;
  assert.deepEqual(rows.slice(0, 4).map(({ target, directness, citations }) => [target, directness, citations]), [
    [{ endpointId: 'cabinet' }, 'indirect', cited('endpoint1')],
    [{ endpointId: 'lender' }, 'indirect', cited('endpoint2')],
    ['link', 'direct', cited('link1')],
    ['link', 'direct', cited('link2')],
  ]);
  assertRelationConsolidated(output);
  addCabinetLenderRelation(fixture, { id: 'endpoint-only', type: 'association', decision: 'approved', reason: 'An unsupported approval.',
    reports: [report('count', 'cabinet', 'inventory-a', 'endpoint1', 'supports'), report('listing', 'lender', 'inventory-a', 'endpoint2', 'supports')] });
  const endpoint = reviewRelations(fixture).review.at(-1);
  assert.equal(endpoint.status, 'unresolved');
  assert.deepEqual(endpoint.cohortGroups, []);
});

test('F2 8fcfa1 original: similar place names stay distinct with an unresolved identity and quoted tentative link; consolidated: evidence grouping and assertion gate', () => {
  const fixture = relationFixture();
  fixture.entities.push(
    { id: 'stop', label: 'Oak Crossing', kind: 'place', refs: refs('placeA') },
    { id: 'district', label: 'Oak Crossings', kind: 'place', refs: refs('placeB') },
  );
  fixture.aliases.push({ id: 'oak-identity', subject: 'stop', object: 'district', revisions: [
    { status: 'unresolved', reason: 'The local sources do not resolve the near-match.', refs: refs('placeA', 'placeB') },
  ] });
  fixture.relations.push({ id: 'possible-route', subject: 'stop', object: 'district', type: 'association',
    scope: 'possible route in the west index', decision: 'unresolved', reason: 'The route is explicitly unconfirmed.',
    reports: [report('route', 'link', null, 'placeLink')] });
  const output = reviewRelations(fixture);
  assert.deepEqual(output.entities.slice(-2).map(({ id, kind, citations }) => [id, kind, citations]), [
    ['stop', 'place', cited('placeA')], ['district', 'place', cited('placeB')],
  ]);
  const { subject, object, status, history } = output.aliasHistory.at(-1);
  assert.deepEqual([subject, object, status, history[0].citations], ['stop', 'district', 'unresolved', cited('placeA', 'placeB')]);
  const route = output.review.at(-1);
  assert.deepEqual([route.subject, route.object, route.type, route.status, route.evidence[0].citations],
    ['stop', 'district', 'association', 'unresolved', cited('placeLink')]);
  assert.deepEqual(output.asserted.map(row => row.id), ['composition']);
  assertRelationConsolidated(output);
});
