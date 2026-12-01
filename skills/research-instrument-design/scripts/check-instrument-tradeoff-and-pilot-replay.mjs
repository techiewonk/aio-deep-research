import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const fixtureUrl = new URL('../assets/instrument-tradeoff-and-pilot-replay.md', import.meta.url);
const version = 'instrument-design-1-v1';

function evaluateCriteria(criteria, observations) {
  return criteria.map(({ id, test, unit, min, max, condition }) => {
    const observation = observations[id];
    const comparable = observation && observation.test === test && observation.unit === unit
      && observation.condition === condition && Number.isFinite(observation.value);
    const bounds = { min, max };
    if (!comparable) return { id, test, unit, condition, bounds, status: 'open' };
    const { value } = observation;
    const pass = (min === undefined || value >= min) && (max === undefined || value <= max);
    return { id, test, unit, condition, bounds, value, status: pass ? 'pass' : 'fail' };
  });
}

function reviewHolder({ conflict, criteria, candidates }) {
  return { conflict, candidates: candidates.map(({ id, principle, change, incompatibility, observations }) => {
    const tests = evaluateCriteria(criteria, observations);
    const decision = incompatibility || tests.some(row => row.status === 'fail') ? 'reject'
      : tests.some(row => row.status === 'open') ? 'open' : 'compatible-in-fixture';
    return { id, principle, change, incompatibility, tests, decision };
  }) };
}

function reviewCase({ request, functionStatement, inherited, observations }) {
  return { request, functionStatement, inherited: evaluateCriteria(inherited, observations) };
}

function reviewLearning({ objectives, tasks, logs, ceilingAt }) {
  return objectives.map(objective => {
    const mapped = tasks.filter(task => task.objective === objective.id);
    const assessments = mapped.map(({ id, skill, cue, maxScores, scored }) => {
      const reasons = [];
      if (skill !== objective.skill) reasons.push('skill-mismatch');
      if (cue) reasons.push('answer-cue');
      if (scored === 0) reasons.push('no-scored-evidence');
      else if (maxScores / scored >= ceilingAt) reasons.push('ceiling');
      return { id, reasons, supportsOutcome: reasons.length === 0 };
    });
    const evidence = assessments.filter(a => a.supportsOutcome).map(a => a.id);
    return {
      objective: objective.id, missingAssessment: mapped.length === 0, assessments, evidence,
      inference: evidence.length ? 'demonstration on aligned task only; gain not measured' : 'no learning inference',
      logs: logs.filter(log => log.objective === objective.id).map(({ kind, permitted }) => ({
        kind, use: permitted ? 'exposure-only' : 'excluded', learningEvidence: false,
      })),
    };
  });
}

function wilson95(selected, n) {
  const p = selected / n;
  const z = 1.959963984540054;
  const scale = 1 + z ** 2 / n;
  const center = (p + z ** 2 / (2 * n)) / scale;
  const margin = z * Math.sqrt(p * (1 - p) / n + z ** 2 / (4 * n ** 2)) / scale;
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

function equalAmounts(left, right) {
  return left.length === right.length && left.every((amount, index) => amount === right[index]);
}

function reviewChoices({ assumptions, states, tasks }) {
  const reviewed = tasks.map(({ id, mode, frame, prompt, choice, promised, observed, check, answers }) => {
    const findings = [];
    // A strictly dominated alternative does not test understanding of the tradeoff.
    if (check.type !== 'state-payout' || check.optionIndex !== 1 || !Number.isInteger(check.stateIndex)
        || check.stateIndex < 0 || check.stateIndex >= states.length
        || check.key !== choice[check.optionIndex][check.stateIndex]) findings.push('defective-comprehension-check');
    if (check.options?.some((a, index, options) => options.some((b, other) => index !== other
      && a.every((amount, i) => amount <= b[i]) && a.some((amount, i) => amount < b[i])))) findings.push('dominated-attention-check');
    if (mode === 'incentivized' && (!promised || !observed || promised.length !== choice.length
        || observed.length !== promised.length || !promised.every((row, i) => equalAmounts(row, choice[i]))
        || !observed.every((row, i) => equalAmounts(row, promised[i])))) findings.push('payout-mismatch');
    const n = answers.length;
    const selected = answers.filter(answer => answer === 'variable').length;
    return { id, mode, frame, prompt, choice, promised, observed, check, findings,
      estimand: `${mode} share choosing the variable option over the fixed option for this offer`,
      estimate: findings.length || !n ? null : { selected, n, share: selected / n, interval95: wilson95(selected, n) } };
  });
  return { assumptions, states, tasks: reviewed, crossModeInference: 'withheld: unmatched frames and payout modes',
    discordanceLimit: 'different task shares describe these offers only; they do not isolate framing, incentives, or individual preference changes',
    demandForecast: 'withheld' };
}

function correlation(pairs) {
  const n = pairs.length;
  const mx = pairs.reduce((sum, pair) => sum + pair[0], 0) / n;
  const my = pairs.reduce((sum, pair) => sum + pair[1], 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of pairs) {
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
    xy += (x - mx) * (y - my);
  }
  return { n, r: n >= 3 && xx && yy ? xy / Math.sqrt(xx * yy) : null };
}

function reviewValidity({ construct, rows, controlledComparison }) {
  const paired = rows.filter(row => [row.score, row.proxy, row.cue].every(Number.isFinite));
  const convergent = correlation(paired.map(({ score, proxy }) => [score, proxy]));
  const discriminant = correlation(paired.map(({ score, cue }) => [score, cue]));
  const strongerCue = convergent.r !== null && discriminant.r !== null && Math.abs(discriminant.r) > Math.abs(convergent.r);
  return { construct, convergent: { source: 'expected-proxy', ...convergent },
    discriminant: { source: 'formatting-cue', ...discriminant }, strongerCue, claim: 'withheld',
    reason: strongerCue ? 'unrelated cue stronger; controlled comparison pending' : 'correlations alone do not validate the construct',
    controlledComparison: { plan: controlledComparison, status: 'not-run' } };
}

function reviewPilot({ viewports, stages, sessions }) {
  const aggregate = viewports.flatMap(viewport => stages.map(stage => {
    const exposures = sessions.filter(session => session.viewport === viewport)
      .flatMap(session => session.stages.filter(row => row.id === stage));
    const elapsed = exposures.map(row => row.events.at(-1).second - row.events[0].second);
    const completed = exposures.filter(row => row.events.at(-1).kind === 'complete');
    return { viewport, stage, reached: exposures.length, completed: completed.length,
      exits: exposures.filter(row => row.events.at(-1).kind === 'exit').length,
      validationFailures: exposures.reduce((n, row) => n + row.events.filter(event => event.kind === 'validation-failure').length, 0),
      recovered: completed.filter(row => row.events.slice(0, -1).some(event => event.kind === 'validation-failure')).length,
      meanElapsedSeconds: elapsed.length ? elapsed.reduce((sum, seconds) => sum + seconds, 0) / elapsed.length : null };
  }));
  return { scope: 'fictional aggregate only', sessionStarts: sessions.length, stages: aggregate };
}

// This is a replay of one bounded, bundled record, not an engine for uploaded data.
export function replayInstrumentDesign() {
  const bytes = readFileSync(fixtureUrl);
  if (bytes.length > 24 * 1024) throw new Error('Fixture exceeds 24 KiB');
  const blocks = [...bytes.toString('utf8').matchAll(/```instrument-design-1-v1\r?\n([\s\S]*?)\r?\n```/g)];
  if (blocks.length !== 1) throw new Error('Expected exactly one instrument design record');
  const record = JSON.parse(blocks[0][1]);
  if (record.version !== version) throw new Error('Unexpected instrument design version');
  return { version, fixtureSha256: createHash('sha256').update(bytes).digest('hex'), scope: 'synthetic; no authorization or real-world validation',
    design: { holder: reviewHolder(record.holder), storageCase: reviewCase(record.storageCase) },
    learning: reviewLearning(record.learning), choices: reviewChoices(record.choices),
    validity: reviewValidity(record.validity), pilot: reviewPilot(record.pilot) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw new Error('Expected no arguments; only the bundled fixture is read');
    console.log(JSON.stringify(replayInstrumentDesign(), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
