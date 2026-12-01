import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const asset = new URL('../../../skills/research-protocol-review/assets/versioned-proposal-review-handoff.md', import.meta.url);
const fixture = JSON.parse(readFileSync(asset, 'utf8').match(/^```json proposal-handoff-v1\r?\n([\s\S]*?)^```$/m)[1]);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const reviewSubjects = ['framework', 'procedure', 'introduction'];
const subject = (proposal, section) => digest([digest(proposal.part1), section, proposal.part2[section]]);
const validation = (proposal, claim) => digest([
  digest(proposal.part1), claim.procedureDependent ? subject(proposal, 'procedure') : null, claim,
]);
const pin = proposal => {
  const approved = structuredClone(proposal);
  return {
    approved,
    part1Sha256: digest(approved.part1),
    dispositions: reviewSubjects.map(section => ({ section, state: 'approved',
      reviewer: 'fictional-independent-reviewer', subjectSha256: subject(approved, section) })),
    handoffSha256: digest(approved),
  };
};
const revise = edit => {
  const candidate = structuredClone(fixture);
  edit(candidate);
  return candidate;
};
const claim = (report, id = 'wait') => report.claims.find(row => row.id === id);
const driftBinding = (prior, candidate, field) => digest([
  prior.part1Sha256, field, prior.approved.part1[field], candidate.part1[field],
]);

// Desk-check model for these fictional records only. It cannot verify an actor's authority.
function inspect(prior, candidate, { decisions = [], proposals = [], language = prior.approved.language ?? 'en' } = {}) {
  const { approved, dispositions } = prior;
  assert.equal(digest(approved), prior.handoffSha256);
  assert.equal(digest(approved.part1), prior.part1Sha256);
  assert.deepEqual(candidate.claims.map(row => row.id), approved.claims.map(row => row.id));
  assert.deepEqual(candidate.budget, approved.budget);
  const part1Sha256 = digest(candidate.part1);
  const review = Object.fromEntries(dispositions.map(row => [row.section,
    row.subjectSha256 === subject(candidate, row.section) ? 'approved' : 'stale']));
  const drift = Object.keys(approved.part1).flatMap(field => {
    const from = approved.part1[field];
    const to = candidate.part1[field];
    if (digest(from) === digest(to)) return [];
    const binding = driftBinding(prior, candidate, field);
    const decision = decisions.find(row => row.binding === binding && (
      (row.role === 'fixture-owner' && row.disposition === 'accepted') ||
      (row.role === 'fixture-reviewer' && row.disposition === 'flagged')
    ));
    return [{ field, from, to, binding, disposition: decision?.disposition ?? 'unreviewed',
      role: decision?.role ?? null, rationale: decision?.rationale ?? null }];
  });
  const claims = candidate.claims.map((row, index) => {
    const old = approved.claims[index];
    const priorBinding = validation(approved, old);
    const binding = validation(candidate, row);
    const changed = binding !== priorBinding;
    return {
      id: row.id, baseline: row.baseline, priorBaseline: old.baseline, test: row.test, minimum: row.minimum,
      priorBinding, binding, mapping: changed ? 'rebind-required' : 'retained',
      status: !row.baseline ? 'open-missing-baseline' : changed ? 'open-review' : 'specified-unrun',
    };
  });
  let reserved = candidate.budget.main;
  let rank = 0;
  const diagnostics = candidate.budget.diagnostics.map(row => {
    if (!row.necessary || reserved + row.cost > candidate.budget.cap) return { ...row, status: 'deferred' };
    reserved += row.cost;
    return { ...row, status: 'reserved', rank: ++rank };
  });
  const blockers = [
    ...(part1Sha256 === prior.part1Sha256 ? [] : ['part1-not-approved']),
    ...Object.keys(review).filter(key => review[key] === 'stale').map(key => `stale:${key}`),
    ...drift.filter(row => row.disposition !== 'accepted').map(row => `unresolved-drift:${row.field}`),
    ...claims.filter(row => !row.baseline).map(row => `missing-baseline:${row.id}`),
    ...claims.filter(row => row.mapping === 'rebind-required').map(row => `review-mapping:${row.id}`),
    ...(candidate.stop?.trim() ? [] : ['missing-stop-condition']),
  ];
  const handedOffSha256 = digest(candidate);
  return {
    label: language === 'es' ? 'Tarjeta de confirmación' : 'Confirmation card',
    approvedPart1Sha256: prior.part1Sha256, part1Sha256, part2Sha256: digest(candidate.part2),
    nonGoals: structuredClone(candidate.part1.nonGoals), review, drift, claims,
    priorDispositions: structuredClone(dispositions), proposals: structuredClone(proposals),
    citations: structuredClone(candidate.citations), relatedWork: candidate.part2.relatedWork,
    budgetCap: candidate.budget.cap, reserved, diagnostics, blockers,
    priorHandoffSha256: prior.handoffSha256,
    priorHandoff: handedOffSha256 === prior.handoffSha256 ? 'same-revision' : 'historical-stale',
    handoff: blockers.length ? 'withheld' : 'planning-review-only', executionAuthority: 'not-granted',
  };
}

const prior = pin(fixture);
const procedureRevision = ({ part2 }) => { part2.procedure = 'Replay pairs by shift before calculating wait.'; };
const loseBaseline = ({ claims }) => { claims[0].baseline = null; };
const noStop = candidate => { candidate.stop = null; };

// Each consolidated observation uses its own unchanged-Part-1 candidate, not the original's receipt.
function consolidated(kind, base = fixture) {
  const original = pin(base);
  const candidate = structuredClone(base);
  candidate.part2.procedure += ' Group pairs by replay shift.';
  loseBaseline(candidate);
  if (kind === 'handoff') noStop(candidate);
  const report = inspect(original, candidate);
  assert.equal(report.part1Sha256, original.part1Sha256);
  assert.notEqual(report.part2Sha256, digest(base.part2));
  assert.deepEqual(report.review, { framework: 'approved', procedure: 'stale', introduction: 'approved' });
  assert.equal(claim(report).status, 'open-missing-baseline');
  assert.equal(claim(report, 'count').mapping, 'retained');
  assert.deepEqual(report.priorDispositions, original.dispositions);
  assert.equal(report.handoff, 'withheld');
  assert.ok(report.blockers.includes('missing-baseline:wait'));
  assert.equal(report.blockers.includes('missing-stop-condition'), kind === 'handoff');
  assert.equal(report.executionAuthority, 'not-granted');
}

// First fragment: originals and consolidated observations run separately.
test('F1 319f8025 original: frozen claims, budget and ranked necessary diagnostic', () => {
  const candidate = revise(value => { loseBaseline(value); noStop(value); });
  const result = inspect(prior, candidate);
  assert.deepEqual(result.claims.map(row => row.id), ['wait', 'count']);
  assert.equal(result.budgetCap, 3);
  assert.equal(result.reserved, 3);
  assert.deepEqual(result.diagnostics.map(({ id, rank, status }) => [id, rank, status]),
    [['remove-routing', 1, 'reserved'], ['repeat-seed', undefined, 'deferred']]);
  assert.deepEqual(result.blockers, ['missing-baseline:wait', 'review-mapping:wait', 'missing-stop-condition']);
  assert.equal(result.handoff, 'withheld');
  assert.equal(inspect(prior, fixture).handoff, 'planning-review-only');
});
test('F1 319f8025 consolidated: Methods-only blocker pair', () => consolidated('handoff'));

test('F1 68d6b7c6 original: one incomplete test with stable IDs and non-goals', () => {
  const result = inspect(prior, revise(loseBaseline));
  assert.deepEqual(result.nonGoals, ['No live queues', 'No staff evaluation']);
  assert.deepEqual(result.claims.map(row => [row.id, row.status]),
    [['wait', 'open-missing-baseline'], ['count', 'specified-unrun']]);
  assert.equal(claim(result).priorBaseline, 'one-lane replay');
  assert.equal(claim(result).baseline, null);
  assert.equal(claim(result).test, 'paired median contrast');
});
test('F1 68d6b7c6 consolidated: Methods invalidates only its approval and dependent mapping', () => consolidated('methods'));

test('F1 693066d4 original: record declined complexity and unresolved scope separately', () => {
  const candidate = revise(value => {
    value.part1.window = 'morning synthetic shifts';
    value.part2.framework += ' Add an extra ranking stage.';
  });
  const rejected = { id: 'ranking', disposition: 'rejected', rationale: 'Extra ranking does not isolate routing.',
    subjectSha256: subject(candidate, 'framework') };
  const flagged = { role: 'fixture-reviewer', disposition: 'flagged', rationale: 'The narrower window changes coverage.',
    binding: driftBinding(prior, candidate, 'window') };
  const result = inspect(prior, candidate, { proposals: [rejected], decisions: [flagged] });
  assert.deepEqual(result.proposals, [rejected]);
  assert.deepEqual(result.drift.map(({ field, from, to, disposition, rationale }) => [field, from, to, disposition, rationale]),
    [['window', 'all synthetic shifts', 'morning synthetic shifts', 'flagged', flagged.rationale]]);
  assert.equal(claim(result).priorBaseline, 'one-lane replay');
  assert.equal(result.handoff, 'withheld');
});
test('F1 693066d4 consolidated: held Part 1, stale procedure and missing comparator', () => consolidated('methods'));

test('F1 6a6f37ce original: three separate review subjects and pending citation', () => {
  const result = inspect(prior, revise(procedureRevision));
  assert.equal(result.part1Sha256, prior.part1Sha256);
  assert.equal(new Set(result.priorDispositions.map(row => row.subjectSha256)).size, 3);
  assert.deepEqual(result.review, { framework: 'approved', procedure: 'stale', introduction: 'approved' });
  assert.equal(claim(result).status, 'open-review');
  assert.equal(claim(result, 'count').mapping, 'retained');
  assert.deepEqual(result.citations, [{ id: 'toy-note', state: 'pending' }]);
  assert.equal(result.relatedWork, fixture.part2.relatedWork);
});
test('F1 6a6f37ce consolidated: retained decisions do not permit handoff', () => consolidated('handoff'));

// Second fragment: each original exercises a different revision or decision history.
test('F2 1fb6ce24 original: changed question stales dependent claims and prior handoff', () => {
  const held = structuredClone(prior);
  const candidate = revise(value => { value.part1.question = 'Does routing improve simulated throughput?'; });
  const result = inspect(prior, candidate);
  assert.equal(result.approvedPart1Sha256, held.part1Sha256);
  assert.notEqual(result.part1Sha256, held.part1Sha256);
  assert.deepEqual(result.claims.map(row => row.mapping), ['rebind-required', 'rebind-required']);
  assert.deepEqual(result.priorDispositions, held.dispositions);
  assert.deepEqual(prior, held);
  assert.equal(result.priorHandoffSha256, held.handoffSha256);
  assert.equal(result.priorHandoff, 'historical-stale');
  assert.equal(result.handoff, 'withheld');
});
test('F2 1fb6ce24 consolidated: unchanged problem still needs baseline and stop condition', () => consolidated('handoff'));

test('F2 23e26e3f original: reject bottleneck drift and bind simpler validation obligation', () => {
  const suggestion = revise(value => {
    value.part1.bottleneck = 'arrival forecast accuracy';
    value.part2.framework += ' Add a forecast-ranking stage.';
  });
  const flagged = { role: 'fixture-reviewer', disposition: 'flagged', rationale: 'Forecast accuracy is not routing delay.',
    binding: driftBinding(prior, suggestion, 'bottleneck') };
  const rejected = { id: 'forecast-ranking', disposition: 'rejected', rationale: 'Not needed to isolate routing.',
    subjectSha256: subject(suggestion, 'framework') };
  const suggested = inspect(prior, suggestion, { decisions: [flagged], proposals: [rejected] });
  assert.deepEqual(suggested.drift.map(({ field, disposition }) => [field, disposition]), [['bottleneck', 'flagged']]);
  const simpler = revise(value => {
    procedureRevision(value);
    Object.assign(value.claims[0], { test: 'shift-matched median contrast', baseline: 'same-shift one-lane replay',
      minimum: '20 synthetic pairs in each shift' });
  });
  const revised = inspect(prior, simpler, { proposals: suggested.proposals });
  assert.equal(revised.part1Sha256, prior.part1Sha256);
  assert.deepEqual(revised.drift, []);
  assert.deepEqual(revised.proposals, [rejected]);
  const obligation = claim(revised);
  assert.deepEqual([obligation.test, obligation.baseline, obligation.minimum, obligation.priorBaseline],
    ['shift-matched median contrast', 'same-shift one-lane replay', '20 synthetic pairs in each shift', 'one-lane replay']);
  assert.equal(obligation.binding, validation(simpler, simpler.claims[0]));
  assert.notEqual(obligation.binding, obligation.priorBinding);
  assert.equal(obligation.mapping, 'rebind-required');
  assert.equal(obligation.status, 'open-review');
});
test('F2 23e26e3f consolidated: stale Methods approval and open baseline', () => consolidated('methods'));

test('F2 27337105 original: accepted window does not approve silent outcome swap', () => {
  const candidate = revise(value => {
    value.part1.window = 'morning synthetic shifts';
    value.part1.outcome = 'simulated completions per shift';
  });
  const accepted = { role: 'fixture-owner', disposition: 'accepted', rationale: 'The toy scope may narrow to mornings.',
    binding: driftBinding(prior, candidate, 'window') };
  const result = inspect(prior, candidate, { decisions: [accepted] });
  assert.deepEqual(result.drift.map(({ field, disposition, role }) => [field, disposition, role]),
    [['window', 'accepted', 'fixture-owner'], ['outcome', 'unreviewed', null]]);
  assert.equal(result.approvedPart1Sha256, prior.part1Sha256);
  assert.equal(claim(result).mapping, 'rebind-required');
  assert.ok(result.blockers.includes('unresolved-drift:outcome'));
  assert.ok(!result.blockers.includes('unresolved-drift:window'));
  assert.equal(result.handoff, 'withheld');
  candidate.part1.window = 'evening synthetic shifts';
  assert.equal(inspect(prior, candidate, { decisions: [accepted] }).drift[0].disposition, 'unreviewed');
});
test('F2 27337105 consolidated: preserve problem pin and leave lost baseline open', () => consolidated('methods'));

const spanish = revise(value => {
  value.language = 'es';
  value.part1.question = '¿Cambiar la regla de enrutamiento reduce la espera mediana de la cola simulada?';
  value.part2 = {
    framework: 'Comparar dos reglas con la misma secuencia simulada.',
    procedure: 'Emparejar cada llegada con el inicio de su atención.',
    introduction: 'El estudio solo usa una cola ficticia.',
    relatedWork: 'Nota de comparación ficticia; cita pendiente.',
  };
});

test('F2 2c97bb8a original: bilingual fixture holds Part 1 and selectively stales Part 2', () => {
  const held = pin(spanish);
  const candidate = structuredClone(spanish);
  candidate.part2.procedure += ' Calcular la espera por turno.';
  const result = inspect(held, candidate);
  const englishCard = inspect(held, candidate, { language: 'en' });
  assert.equal(result.label, 'Tarjeta de confirmación');
  assert.equal(englishCard.label, 'Confirmation card');
  assert.deepEqual(result, { ...englishCard, label: 'Tarjeta de confirmación' });
  assert.equal(result.part1Sha256, held.part1Sha256);
  assert.notEqual(result.part2Sha256, digest(spanish.part2));
  assert.deepEqual(result.review, { framework: 'approved', procedure: 'stale', introduction: 'approved' });
  assert.deepEqual(result.blockers, ['stale:procedure', 'review-mapping:wait']);
  assert.equal(result.relatedWork, spanish.part2.relatedWork);
  assert.deepEqual(result.citations, spanish.citations);
  assert.equal(result.priorHandoff, 'historical-stale');
  assert.equal(result.handoff, 'withheld');
});
test('F2 2c97bb8a consolidated: preserve unaffected decisions but block missing baseline and stop', () => consolidated('handoff', spanish));
