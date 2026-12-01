// Bounded toy record checks. No execution, data collection, or inference.
import assert from 'node:assert/strict';

export function readRecord(markdown) {
  assert.ok(Buffer.byteLength(markdown) <= 16_384, 'fixture exceeds 16 KiB');
  const records = [...markdown.replaceAll('\r\n', '\n').matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  assert.equal(records.length, 1, 'expected one JSON record');
  return JSON.parse(records[0][1]);
}

export function checkPhysicalLevels({ factors, rows }, coded) {
  const quantities = [['A', 'temperature', 'degC'], ['B', 'duration', 'min']];
  assert.deepEqual(factors.map(({ id, quantity, unit }) => [id, quantity, unit]), quantities);
  for (const { boundary, spacing, levels } of factors) {
    assert.ok(boundary && Number.isFinite(boundary.min) && Number.isFinite(boundary.max), 'missing boundary');
    const low = levels[-1];
    const high = levels[1];
    assert.ok(low?.role === 'representative' && low.value > boundary.min && low.value < boundary.max &&
      high?.role === 'boundary' && high.value === boundary.max, 'invalid level roles or bounds');
    assert.deepEqual(spacing, { kind: 'difference', step: high.value - low.value }, 'undocumented or inconsistent spacing');
  }
  const expected = coded.runs.map(({ id, block, levels }) => [id, block,
    ...factors.map(factor => factor.levels[levels[factor.id]])]);
  assert.deepEqual(rows, expected, 'physical rows must preserve code, block and level role');
  return { factors, rows, boundaries: coded.boundaries, blocks: coded.blocks };
}

export function checkReplications({ original, plans }) {
  assert.equal(original.id, 'toy-score');
  assert.equal(original.revision, 'toy-score-v1');
  assert.ok(original.claim?.trim());
  return { original, plans: plans.map(plan => {
    assert.equal(plan.originalRevision, original.revision, 'unmatched original revision');
    assert.ok(plan.team?.trim() && original.team?.trim() && plan.team !== original.team, 'same or missing declared team');
    assert.equal(plan.comparator, original.comparator);
    assert.ok(plan.measure?.trim() && original.measure?.trim() && plan.unit?.trim());
    const { level, halfWidth, unit, rationale } = plan.precision;
    assert.ok(level > 0 && level < 1 && Number.isFinite(halfWidth) && halfWidth > 0 &&
      unit === plan.unit && rationale?.trim() && plan.successRule?.trim(), 'incomplete precision or success plan');
    const changedMeasure = plan.measure !== original.measure || plan.unit !== original.unit;
    return { ...plan, fidelity: changedMeasure ? 'conceptual' : 'direct',
      exactMeasureEligible: !changedMeasure, threats: changedMeasure ? ['changed operational measure'] : [],
      outcome: 'not observed' };
  }) };
}

const components = ['cadence', 'unit', 'layout', 'comparator', 'runs'];

export function replayPortfolio({ rules, rounds }) {
  assert.deepEqual(rules, { families: ['serial', 'parallel'], comparator: 'fixed-reference', maxRuns: 8, aggregationUnit: 'points' });
  assert.equal(rounds.length, 2);
  const seen = new Set();
  let previous = new Map();
  let previouslyViable = [];
  return rounds.map((slate, index) => {
    const candidates = slate.map(({ id, family, parents, edits, seed, fitness, novelty }) => {
      assert.ok(id?.trim() && !seen.has(id) && rules.families.includes(family), 'invalid variant identity');
      seen.add(id);
      assert.ok([fitness, novelty].every(score => Number.isFinite(score) && score >= 0 && score <= 10), 'invalid score');
      let design;
      if (index === 0) {
        assert.deepEqual([parents, edits], [[], []]);
        assert.deepEqual(Object.keys(seed).sort(), [...components].sort());
        design = { ...seed };
      } else {
        assert.ok(seed === undefined && [1, 2].includes(parents.length) && new Set(parents).size === parents.length &&
          parents.every(parent => previous.has(parent)), 'parents must be distinct retained variants from the prior round');
        assert.equal(family, previous.get(parents[0]).family);
        design = { ...previous.get(parents[0]).design };
        assert.ok(edits.length > 0 && new Set(edits.map(edit => edit.component)).size === edits.length);
        if (parents.length === 1) assert.equal(edits.length, 1, 'one-parent edit must change exactly one component');
        else assert.ok(edits.some(edit => edit.operator === 'inherit'), 'hybrid must use its second parent');
        for (const { operator, component, value, from } of edits) {
          assert.ok(components.includes(component), 'unknown component');
          assert.ok(operator === 'set' || (operator === 'inherit' && parents.length === 2 && from === parents[1]), 'unknown operator or parent');
          const next = operator === 'set' ? value : previous.get(from).design[component];
          assert.notEqual(next, design[component], 'declared edit is a no-op');
          design[component] = next;
        }
      }
      assert.ok(Number.isSafeInteger(design.runs) && design.runs > 0 &&
        Number.isSafeInteger(design.cadence) && design.cadence > 0 &&
        ['unit', 'layout', 'comparator'].every(key => typeof design[key] === 'string' && design[key].trim()));
      const vetoes = [];
      for (const [rule, component, expected, invalid] of [
        ['run cap', 'runs', rules.maxRuns, design.runs > rules.maxRuns],
        ['frozen comparator', 'comparator', rules.comparator, design.comparator !== rules.comparator],
        ['fixed aggregation unit', 'unit', rules.aggregationUnit, design.unit !== rules.aggregationUnit],
      ]) if (invalid) vetoes.push({ rule, component, expected, observed: design[component] });
      return { id, family, parents, edits, design, fitness, novelty, vetoes };
    });
    const retained = Object.fromEntries(rules.families.map(family => {
      const eligible = candidates.filter(row => row.family === family && !row.vetoes.length);
      eligible.sort((a, b) => b.fitness - a.fitness || b.novelty - a.novelty || a.id.localeCompare(b.id, 'en'));
      return [family, eligible[0]?.id ?? null];
    }));
    const lostViableFamilies = previouslyViable.filter(family => retained[family] === null);
    previous = new Map(candidates.filter(row => retained[row.family] === row.id).map(row => [row.id, row]));
    previouslyViable = rules.families.filter(family => retained[family] !== null);
    return { round: index + 1, candidates, retained, lostViableFamilies };
  });
}

export function checkVisualPilots({ plans, readouts }) {
  assert.deepEqual(plans.map(({ revision }) => revision), ['unit-v1', 'legend-v1']);
  assert.ok(new Set(readouts.map(({ planRevision }) => planRevision)).size === readouts.length &&
    readouts.every(({ planRevision }) => plans.some(({ revision }) => revision === planRevision)), 'duplicate or unknown readout');
  return plans.map(plan => {
    const { revision, stage, sequence, base, component, task, outcome, nPerVariant, minCorrect, variants, feedback } = plan;
    assert.ok(stage === 'preregistered-toy-plan' && sequence === 1 && base === 'toy-display-v1' &&
      component === (revision === 'unit-v1' ? 'unit-label' : 'legend') && task?.trim() &&
      outcome === 'correct comprehension answers' && nPerVariant === 10 && minCorrect === 8,
    'invalid preregistered toy plan');
    if (component === 'legend') assert.deepEqual(feedback,
      { source: 'synthetic-permitted-feedback', theme: 'Confusing legends' });
    assert.ok(variants.length === 2 && new Set(variants.map(({ id }) => id)).size === 2 &&
      new Set(variants.map(({ annotation }) => annotation)).size === 2 && variants.every(variant =>
      Object.keys(variant).sort().join(',') === 'annotation,id' && variant.id?.trim() && variant.annotation?.trim()),
    'expected two distinct annotation-only variants');
    const readout = readouts.find(entry => entry.planRevision === revision);
    if (readout) assert.ok(readout.stage === 'synthetic-readout' && Number.isSafeInteger(readout.sequence) &&
      readout.sequence > sequence, 'readout must follow its plan');
    const rows = readout?.rows ?? [];
    assert.ok(new Set(rows.map(({ id }) => id)).size === rows.length && rows.every(({ id, n, correct, engaged }) =>
      variants.some(variant => variant.id === id) && n === nPerVariant && [correct, engaged].every(count =>
        Number.isSafeInteger(count) && count >= 0 && count <= n)), 'invalid comprehension readout');
    const observations = variants.map(({ id }) => {
      const row = rows.find(entry => entry.id === id);
      return { id, value: row ? { ...row, metThreshold: row.correct >= minCorrect } : null };
    });
    const receipt = { plan, observations, selected: null };
    if (observations.some(({ value }) => value === null)) return { ...receipt, decision: 'open', correctDifference: null };
    const [a, b] = observations.map(({ value }) => value);
    const correctDifference = b.correct - a.correct;
    if (!a.metThreshold && !b.metThreshold) return { ...receipt, decision: 'no variant meets threshold', correctDifference };
    if (correctDifference === 0) return { ...receipt, decision: 'null observed contrast', correctDifference };
    return { ...receipt, decision: 'toy threshold and contrast favor one variant', correctDifference,
      selected: correctDifference > 0 ? b.id : a.id };
  });
}
