const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const plan = Object.freeze({ revision: 'interface-plan-r1', arms: Object.freeze(['plain', 'tabbed']),
  allocation: Object.freeze([0.5, 0.5]), primary: 'same-window task completion among assigned sessions',
  threshold: 0.10, designControlRisk: 0.30, designTreatmentRisk: 0.50, alpha: 0.05, power: 0.80,
  monitorDay: 7, analysisDay: 14, guardrail: 'same-window repeat-help risk difference', guardrailLimit: 0.05 });
const z = 1.959963984540054;

export function design() {
  const { designControlRisk: c, designTreatmentRisk: t, threshold } = plan;
  const variance = p => p * (1 - p);
  const nullVariance = variance(c) + variance(c + threshold);
  const alternativeVariance = variance(c) + variance(t);
  const separation = t - (c + threshold);
  const perArm = Math.ceil(((z * Math.sqrt(nullVariance) + 0.8416212335729143 * Math.sqrt(alternativeVariance)) / separation) ** 2);
  return { ...plan, method: 'normal approximation at the benefit boundary; lower end of two-sided 95% interval',
    nullVariance, alternativeVariance, separation, perArm };
}

// Input is a complete aggregate snapshot for a fictional experiment. A guardrail-only
// look must not contain primary counts; no secondary efficacy or rerun route exists here.
export function decision(looks) {
  const spec = design();
  requireThat(Array.isArray(looks) && looks.length > 0, 'At least one look is required.');
  let lastDay = 0;
  let previous = { assigned: [0, 0], repeatHelp: [0, 0] };
  let stopped = false;
  let integrityHold = false;
  const audit = [];
  let primary = null;
  let disposition = 'monitor-only';
  for (const { day, assigned, repeatHelp, completions } of looks) {
    requireThat(!stopped && !integrityHold, 'No later look before review.');
    requireThat((day === spec.monitorDay || day === spec.analysisDay) && day > lastDay, 'Unexpected look day.');
    const final = day === spec.analysisDay;
    requireThat(final || completions === undefined, 'Routine monitoring is guardrail-only.');
    const pair = (values, valid) => Array.isArray(values) && values.length === 2 && [0, 1].every(i => valid(values[i], i));
    requireThat(pair(assigned, (n, i) => Number.isSafeInteger(n) && n >= Math.max(1, previous.assigned[i]) && n <= 10000),
      'Invalid assigned denominators.');
    const counts = events => requireThat(pair(events, (n, i) => Number.isInteger(n) && n >= 0 && n <= assigned[i]),
      'Missing or invalid event count.');
    counts(repeatHelp);
    requireThat(repeatHelp.every((n, i) => n >= previous.repeatHelp[i] && n - previous.repeatHelp[i] <= assigned[i] - previous.assigned[i]),
      'Repeat-help totals do not reconcile with prior look.');
    const [c, t] = assigned;
    const expected = (c + t) / 2;
    const chiSquared = expected < 5 ? null : (c - t) ** 2 / (c + t);
    const allocation = chiSquared === null ? 'not-assessed' : chiSquared > z ** 2 ? 'integrity-concern' : 'no-flag';
    const excessNumerator = repeatHelp[1] * c - repeatHelp[0] * t;
    const guardrailExcess = excessNumerator / (c * t);
    const limitBasisPoints = Math.round(spec.guardrailLimit * 10000);
    const breach = 10000 * excessNumerator >= limitBasisPoints * c * t;
    stopped = breach;
    integrityHold = allocation === 'integrity-concern';
    audit.push({ day, assigned: [...assigned], expected: [expected, expected], chiSquared, allocation,
      repeatHelp: [...repeatHelp], guardrailExcess, breach, use: final ? 'scheduled-final' : 'guardrail-only' });
    if (breach) disposition = 'stop-review';
    else if (integrityHold) disposition = 'integrity-concern';
    else if (final) {
      counts(completions);
      const [pC, pT] = completions.map((n, i) => n / assigned[i]);
      const estimate = pT - pC;
      // The replay uses a Wald interval only in the prespecified large-count regime.
      const ready = assigned.every((n, i) => n >= spec.perArm && Math.min(completions[i], n - completions[i]) >= 10);
      const margin = ready ? z * Math.sqrt(pC * (1 - pC) / c + pT * (1 - pT) / t) : null;
      const interval = ready ? [estimate - margin, estimate + margin] : null;
      primary = { completions: [...completions], assigned: [...assigned], estimate, interval,
        method: ready ? 'unpooled Wald, two-sided 95%' : null, use: ready ? 'efficacy' : 'descriptive-only' };
      disposition = !interval ? 'inconclusive' : interval[1] < spec.threshold ? 'benefit-not-supported' :
        interval[0] > spec.threshold ? 'benefit-supported-review-only' : 'inconclusive';
    }
    lastDay = day;
    previous = { assigned, repeatHelp };
  }
  return { spec, audit, primary, disposition, rerunAuthorized: false };
}
