import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { reviewQualitative } from './check-qualitative-design-and-causal-adjustment-review.mjs';

const text = x => typeof x === 'string' && x.trim().length > 0;
const requireRecord = (ok, message) => { if (!ok) throw new Error(message); };
const needText = (...fields) => requireRecord(fields.every(text), 'Missing required record text');
const count = n => Number.isSafeInteger(n) && n >= 0;
function index(rows, label) {
  requireRecord(Array.isArray(rows) && rows.length && rows.every(r => text(r?.id)) &&
    new Set(rows.map(r => r.id)).size === rows.length, `Expected unique ${label} IDs`);
  return new Map(rows.map(r => [r.id, r]));
}

function trial({ draftRevision, arms, concealment }) {
  needText(draftRevision, concealment.evidence);
  requireRecord(['violation', 'no-violation-recorded', 'unknown'].includes(concealment.status), 'Expected a concealment finding');
  index(arms, 'arm');
  const cases = new Set();
  return { draftRevision, concealment: { ...concealment, review: concealment.status === 'no-violation-recorded' ? 'recorded' : 'open' },
    arms: arms.map(({ id, assigned, analyzed, exclusions }) => {
      const reasons = Array.isArray(exclusions) && exclusions.every(row => {
        if (!text(row?.id) || !text(row.reason) || cases.has(row.id)) return false;
        cases.add(row.id);
        return true;
      });
      requireRecord(reasons && count(assigned) && count(analyzed), 'Expected reported counts and unique, reasoned exclusions');
      const reconciled = assigned - analyzed === exclusions.length;
      return { id, assigned, analyzed, exclusions, status: reconciled ? 'reconciled' : 'open-count-discrepancy' };
    }), pooled: false };
}

function qualitative({ questions, quotes }) {
  const questionKinds = { interpretive: 'interview-study', 'policy-comparison': 'comparative-case' };
  const evidence = reviewQualitative({ questions: [], quotes }).evidence;
  index(questions, 'question');
  return { evidence, questions: questions.map(({ id, aim, question, options }) => {
    needText(question);
    requireRecord(Object.hasOwn(questionKinds, aim), 'Unknown qualitative question type');
    index(options, 'qualitative option');
    requireRecord(options.length > 1, 'Expected rival qualitative options');
    return { id, aim, question, options: options.map(option => {
      const { method, ontology, epistemology, axiology, alignment, recruitment, collection, analysis, negativeCases, accessRationale, fitRationale } = option;
      needText(method, ontology, epistemology, axiology, alignment, recruitment, collection, analysis, negativeCases, accessRationale, fitRationale);
      const gaps = [];
      if (option.accessConfirmed !== true) gaps.push('access');
      if (method === 'participatory' && option.interpretationRole !== true) gaps.push('interpretation-role');
      if (option.unconventional === true && !text(option.departureRationale)) gaps.push('justify-departure');
      return { ...option, fitsDefaultRoute: method === questionKinds[aim], gaps,
        status: gaps.length ? 'rejected-as-proposed' : 'compare-on-recorded-rationale',
        nextStep: gaps.length ? 'revise-or-justify-without-relabeling' : null };
    }) };
  }) };
}

function precedent({ draftRevision, comparators, precedents, review }) {
  needText(draftRevision, review.id, review.draftRevision);
  requireRecord(review.status === 'pending', 'This handoff records pending review only');
  index(comparators, 'comparator');
  if (precedents.length) index(precedents, 'precedent');
  const comparatorIds = new Set(comparators.map(row => row.id));
  for (const row of precedents) {
    needText(row.revision, row.locator, row.rationale);
    requireRecord(typeof row.applicable === 'boolean' && comparatorIds.has(row.comparator), 'Unlinked precedent applicability entry');
  }
  return { draftRevision, review: { ...review, current: review.draftRevision === draftRevision }, authorization: 'not-established',
    comparators: comparators.map(row => {
      const evidence = precedents.filter(p => p.comparator === row.id);
      return { ...row, evidence, status: evidence.some(p => p.applicable) ? 'precedent-linked-review-pending' : 'open-no-applicable-precedent' };
    }) };
}

function alternatives({ factors, constraints, limit = 100, change }) {
  const byFactor = index(factors, 'factor');
  requireRecord(count(limit) && limit > 0 && limit <= 10000, 'Invalid enumeration limit');
  let total = 1;
  const levels = factors.map(f => {
    requireRecord(Array.isArray(f.levels) && f.levels.length && f.levels.every(text) &&
      new Set(f.levels).size === f.levels.length, 'Expected unique level IDs');
    total *= f.levels.length;
    return f.levels;
  });
  requireRecord(Number.isSafeInteger(total), 'Design space exceeds exact integer range');
  const rules = constraints.length ? index(constraints, 'constraint') : new Map();
  for (const rule of rules.values()) {
    needText(rule.rationale);
    requireRecord(Object.keys(rule.forbidden).length && Object.entries(rule.forbidden).every(([id, level]) =>
      byFactor.get(id)?.levels.includes(level)), 'Constraint references an unknown factor or level');
  }
  const candidates = [], exclusions = [];
  const examined = Math.min(total, limit);
  for (let ordinal = 0; ordinal < examined; ordinal++) {
    let cursor = ordinal;
    const values = levels.map((_, j) => {
      const choices = levels[levels.length - j - 1];
      const choice = choices[cursor % choices.length];
      cursor = Math.floor(cursor / choices.length);
      return choice;
    }).reverse();
    const tuple = Object.fromEntries(factors.map((f, i) => [f.id, values[i]]));
    const hits = constraints.filter(rule => Object.entries(rule.forbidden).every(([k, v]) => tuple[k] === v));
    if (hits.length) exclusions.push({ ordinal, tuple, constraintIds: hits.map(row => row.id) });
    else candidates.push({ ordinal, tuple });
  }
  const { assumption, before, after, constraintId, budget, beforeCost, afterCost, fixed, outcome } = change;
  needText(assumption, before, after, constraintId, outcome.measure, outcome.check);
  requireRecord(before !== after && [budget, beforeCost, afterCost].every(v => Number.isFinite(v) && v >= 0) &&
    beforeCost > budget && afterCost <= budget && Object.keys(fixed).length > 0 && !Object.hasOwn(fixed, assumption), 'Expected a feasible named change with fixed assumptions');
  return { factors, constraints, candidates, exclusions, examined, total,
    unexamined: examined === total ? null : { fromOrdinal: examined, throughOrdinal: total - 1, count: total - examined },
    order: 'declared factor/level order, last factor changes fastest', change, selection: 'not-made' };
}

function pooling({ countries, items, strata, claim }) {
  const ids = index(countries, 'country');
  needText(claim);
  requireRecord(countries.length >= 2, 'Expected multiple countries');
  for (const row of countries) needText(row.instrumentRevision, row.translationRevision, row.pilotRevision, row.heterogeneityNote);
  index(items, 'item');
  for (const row of items) {
    needText(row.evidence);
    requireRecord(Object.keys(row.equivalence).length === countries.length && countries.every(c =>
      ['pass', 'fail', 'unknown'].includes(row.equivalence[c.id])), 'Expected equivalence by country for each item');
  }
  index(strata, 'stratum');
  requireRecord(strata.every(s => ids.has(s.country) && count(s.available) && count(s.minimum) && s.minimum > 0) &&
    countries.every(c => strata.some(s => s.country === c.id)), 'Expected planned independent-unit counts for each country');
  const nonequivalent = items.filter(i => countries.some(c => i.equivalence[c.id] !== 'pass')).map(i => i.id);
  const underpowered = strata.filter(s => s.available < s.minimum).map(s => s.id);
  const withinCountry = countries.map(c => {
    const blockers = strata.filter(s => s.country === c.id && underpowered.includes(s.id)).map(s => s.id);
    if (c.localMeasureSupported !== true) blockers.push('local-measure-unverified');
    return { country: c.id, claim, blockers, status: blockers.length ? 'blocked' : 'eligible-local-only' };
  });
  const pooledBlockers = [...nonequivalent.map(id => `item:${id}`), ...underpowered.map(id => `stratum:${id}`),
    ...countries.filter(c => c.heterogeneityReviewed !== true || c.localMeasureSupported !== true).map(c => `country-review:${c.id}`)];
  return { countries, items, strata, nonequivalent, underpowered, withinCountry, pooled: { claim, blockers: pooledBlockers,
    status: pooledBlockers.length ? 'blocked' : 'eligible-for-review' } };
}

function reviews({ lenses, conditional, criteria, designs, comparison, owner }) {
  index(lenses, 'lens');
  requireRecord(lenses.length >= 2 && new Set(lenses.map(l => l.position)).size >= 2, 'Expected recorded disagreement');
  for (const l of lenses) needText(l.position, l.objection, l.evidence);
  needText(conditional.decision, conditional.premise, conditional.check, conditional.reverseIf, conditional.revisedDecision, owner);
  index(criteria, 'criterion');
  for (const c of criteria) needText(c.rule);
  const designIds = index(designs, 'design');
  requireRecord(designs.length >= 2 && new Set(designs.map(d => d.proposalRef)).size === designs.length,
    'Expected separately recorded design proposals');
  for (const d of designs) needText(d.proposalRef, d.assignmentUnit, d.biasObjection, d.evidence);
  requireRecord(comparison.length === criteria.length && new Set(comparison.map(c => c.criterion)).size === criteria.length &&
    criteria.every(c => comparison.some(row => row.criterion === c.id)), 'Expected comparison on all declared criteria');
  for (const row of comparison) {
    needText(row.rationale);
    requireRecord(Object.keys(row.byDesign).length === designIds.size && designs.every(d => text(row.byDesign[d.id])),
      'Each criterion must compare every design');
  }
  return { critique: { lenses, conditional, independence: 'simulated-lenses-not-independent-experts' },
    comparison: { criteria, designs, comparison, selection: 'pending-owner', owner } };
}

function cycles({ cycles, transfer }) {
  index(cycles, 'cycle');
  needText(transfer.context, transfer.similarityToCheck, transfer.rationale);
  requireRecord(cycles.length >= 2, 'Expected successive cycles');
  const pending = new Map();
  const ledger = cycles.map((cycle, i) => {
    needText(cycle.plan);
    index(cycle.rights, 'participant role');
    for (const role of cycle.rights) needText(role.decisionRight);
    const observations = index(cycle.observations, 'observation');
    for (const observation of observations.values()) needText(observation.finding, observation.locator);
    if (cycle.objections.length) index(cycle.objections, 'objection');
    for (const o of cycle.objections) {
      needText(o.text);
      requireRecord(!pending.has(o.id) && o.status === 'open', 'Expected a distinct unresolved objection');
      pending.set(o.id, o);
    }
    if (i < cycles.length - 1) {
      needText(cycle.handoff.rationale);
      requireRecord(observations.has(cycle.handoff.observation) && cycle.handoff.next === cycles[i + 1].id &&
        cycle.handoff.nextPlan === cycles[i + 1].plan && cycle.plan !== cycle.handoff.nextPlan,
      'Expected linked observation and changed next plan');
    }
    return { ...cycle, openObjections: [...pending.values()] };
  });
  return { cycles: ledger, transfer, representativeInference: 'not-supported' };
}

function priorEvidence({ target, results, sensitivity }) {
  const dimensions = ['outcome', 'unit', 'contrast', 'window', 'population'];
  needText(...dimensions.map(k => target[k]));
  index(results, 'prior result');
  const assessed = results.map(row => {
    needText(row.revision, row.locator, row.method, row.assumptions, ...dimensions.map(k => row[k]));
    requireRecord(Number.isFinite(row.effect), 'Expected finite prior effect');
    const mismatch = dimensions.filter(key => row[key] !== target[key]);
    return { ...row, mismatch };
  });
  const planning = assessed.filter(r => !r.mismatch.length).map(row => {
    if (text(row.confound)) {
      const fallback = Object.hasOwn(sensitivity, row.id) && sensitivity[row.id];
      needText(fallback?.rationale);
      requireRecord(Array.isArray(fallback.scenarios) && fallback.scenarios.length >= 2 &&
        fallback.scenarios.every(Number.isFinite) && new Set(fallback.scenarios).size >= 2, 'Expected distinct sensitivity scenarios');
      return { ...row, status: 'conditional-planning-input', fallback };
    }
    return { ...row, status: 'planning-input' };
  });
  return { target, planning, excluded: assessed.filter(r => r.mismatch.length) };
}

function observational(records) {
  index(records, 'observational design');
  return records.map(record => {
    const blockers = [];
    let observations = null;
    let independentValidation = null;
    let units = null;
    switch (record.kind) {
      case 'matched':
        needText(record.caseFrame, record.controlFrame, record.recruitmentRule);
        if (record.caseFrame !== record.controlFrame) blockers.push('out-of-frame-controls');
        break;
      case 'timeline': {
        const { eligibility, timeZero, assignment, followUp, ascertainmentStart, ascertainmentEnd, exposureKnown } = record;
        requireRecord([eligibility, timeZero, assignment, followUp, ascertainmentStart, ascertainmentEnd, exposureKnown].every(Number.isFinite) &&
          ascertainmentEnd >= ascertainmentStart, 'Expected ordered ascertainment window and numeric times');
        if (eligibility !== timeZero || assignment !== timeZero || followUp !== timeZero) blockers.push('time-zero-misalignment');
        if (ascertainmentStart < eligibility) blockers.push('ascertainment-before-eligibility');
        if (exposureKnown > timeZero) blockers.push('future-defined-exposure-immortal-time-risk');
        index(record.observations, 'outcome observation');
        observations = record.observations.map(({ id, day, ascertainable, value }) => {
          requireRecord(Number.isFinite(day) && typeof ascertainable === 'boolean', 'Expected ascertainment metadata');
          const usable = ascertainable && day >= Math.max(eligibility, followUp, ascertainmentStart) && day <= ascertainmentEnd;
          return { id, day, value: usable ? value ?? null : null };
        });
        break;
      }
      case 'nested': {
        needText(record.independentUnit, record.analysisUnit, record.subunit);
        index(record.rows, 'nested observation');
        const parents = new Map(), batches = new Map();
        for (const row of record.rows) {
          needText(row.parent, row.batch);
          if (!parents.has(row.parent)) parents.set(row.parent, new Set());
          if (!batches.has(row.batch)) batches.set(row.batch, new Set());
          parents.get(row.parent).add(row.batch);
          batches.get(row.batch).add(row.parent);
        }
        if ([...parents.values()].every(s => s.size === 1) && [...batches.values()].every(s => s.size === 1)) blockers.push('parent-batch-alias');
        if (record.analysisUnit === record.subunit && record.rows.length > parents.size) blockers.push('subunit-pseudoreplication');
        units = { independent: record.independentUnit, analysis: record.analysisUnit, independentCount: parents.size, subunitCount: record.rows.length };
        independentValidation = { status: 'unavailable', scope: 'no separate validation record in this preflight' };
        break;
      }
      default: throw new Error('Unknown observational design');
    }
    return { id: record.id, kind: record.kind, blockers, observations, units, independentValidation,
      comparison: blockers.length ? 'blocked' : 'review-required' };
  });
}

export function reviewStudyDesign(data) {
  requireRecord(data?.schema === 'design-grouped-study-design-1', 'Unsupported design packet schema');
  return { schema: data.schema, trial: trial(data.trial), qualitative: qualitative(data.qualitative),
    precedent: precedent(data.precedent), alternatives: alternatives(data.alternatives), pooling: pooling(data.pooling),
    reviews: reviews(data.reviews), cycles: cycles(data.cycles), priorEvidence: priorEvidence(data.priorEvidence),
    observational: observational(data.observational), scope: 'synthetic-design-only' };
}

export function reviewPinnedStudyDesign(bytes, pin) {
  requireRecord(Buffer.isBuffer(bytes) && bytes.length <= 64 * 1024, 'Expected at most 64 KiB');
  requireRecord(/^[0-9a-f]{64}$/.test(pin ?? '') && createHash('sha256').update(bytes).digest('hex') === pin, 'Fixture digest mismatch');
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split(/\r?\n/);
  const marker = '```design-grouped-study-design-1';
  const start = lines.indexOf(marker);
  const end = lines.indexOf('```', start + 1);
  requireRecord(start >= 0 && start === lines.lastIndexOf(marker) && end > start, 'Expected one closed packet block');
  return { fixtureSha256: pin, ...reviewStudyDesign(JSON.parse(lines.slice(start + 1, end).join('\n'))) };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireRecord(process.argv.length === 3, 'Pass a lowercase SHA-256; pipe the fixture bytes to stdin');
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.byteLength;
      requireRecord(size <= 64 * 1024, 'Fixture exceeds 64 KiB');
      chunks.push(chunk);
    }
    console.log(JSON.stringify(reviewPinnedStudyDesign(Buffer.concat(chunks), process.argv[2]), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
