import { createHash } from 'node:crypto';
import { reviewLocale } from './check-pilot-change-and-interface-replays.mjs';

export const fixtureDigest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const id = value => typeof value === 'string' && /^toy-[a-z0-9-]{1,50}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 200 && value.trim().length > 0;
const int = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const list = (rows, min, max) => Array.isArray(rows) && rows.length >= min && rows.length <= max;
const unique = values => new Set(values).size === values.length;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function reviewInstrumentModel({ sha256, fixture }) {
  requireThat(fixture?.version === 1 && sha256 === fixtureDigest(fixture), 'Instrument fixture pin mismatch');
  const { baseline, revised, fidelity, omittedSafeguards, matrix, untested, locale } = fixture;
  requireThat(id(baseline) && id(revised) && baseline !== revised && text(fidelity) &&
    list(omittedSafeguards, 1, 10) && omittedSafeguards.every(text), 'Expected a bounded prototype handoff');
  const validContext = row => [baseline, revised].includes(row.build) && ['dark', 'light'].includes(row.theme) &&
    int(row.widthPx, 240, 2000) && int(row.zoom, 100, 400) && text(row.locale) &&
    ['keyboard', 'touch', 'keyboard+screen-reader'].includes(row.input) && id(row.task);
  const context = row => JSON.stringify([row.build, row.task, row.theme, row.widthPx, row.zoom, row.locale, row.input]);
  requireThat(list(matrix, 1, 32) && list(untested, 1, 32) && [...matrix, ...untested].every(validContext) &&
    unique([...matrix, ...untested].map(context)), 'Invalid or overlapping instrument matrix cells');
  const modeled = matrix.map(row => {
    const { radioSelected, radioUnselected, focusOccluded, submitRightPx, focusOrder, expectedOrder,
      expectedTarget, target, ...scope } = row;
    requireThat((radioSelected === undefined && radioUnselected === undefined) || (text(radioSelected) && text(radioUnselected)), 'Invalid radio evidence');
    requireThat(focusOccluded === undefined || typeof focusOccluded === 'boolean', 'Invalid focus evidence');
    requireThat(submitRightPx === undefined || int(submitRightPx, 0, 10000), 'Invalid clipping evidence');
    requireThat((focusOrder === undefined && expectedOrder === undefined) ||
      [focusOrder, expectedOrder].every(order => list(order, 1, 20) && order.every(id)), 'Invalid focus order evidence');
    requireThat((expectedTarget === undefined && target === undefined) || (id(expectedTarget) && id(target)), 'Invalid task target evidence');
    const findings = [
      radioSelected !== undefined && radioSelected === radioUnselected && 'indistinguishable-selected-radio',
      focusOccluded === true && 'focus-hidden-by-scrim',
      submitRightPx > row.widthPx && 'clipped-submit',
      focusOrder !== undefined && !same(focusOrder, expectedOrder) && 'reordered-focus',
      expectedTarget !== undefined && target !== expectedTarget && 'wrong-navigation-target',
    ].filter(Boolean);
    return { scope, findings, modelEvidence: { radioSelected, radioUnselected, focusOccluded, submitRightPx,
      focusOrder, expectedOrder, expectedTarget, target } };
  });
  requireThat(locale?.build === revised && int(locale.consent?.availablePx, 1, 2000) &&
    int(locale.consent?.textWidthPx, 1, 10000) && text(locale.date?.expected) && text(locale.date?.observed), 'Invalid locale fixture');
  const navigation = modeled.filter(row => row.scope.build === baseline && row.findings.includes('wrong-navigation-target')).map(row => {
    const retry = modeled.find(candidate => context(candidate.scope) === context({ ...row.scope, build: revised }) &&
      candidate.modelEvidence.expectedTarget === row.modelEvidence.expectedTarget && candidate.modelEvidence.target !== undefined);
    return { task: row.scope.task, original: row.scope,
      modelRetest: !retry ? 'not-run' : retry.findings.includes('wrong-navigation-target') ? 'failed-in-model' : 'passed-in-model',
      disposition: 'open-awaiting-observed-task-pass-on-revised-build' };
  });
  return { sha256, baseline, revised, fidelity, omittedSafeguards, disposable: true, uncontrolledUse: 'blocked',
    evidence: 'synthetic-model-only', observedKeyboard: 'not-observed', observedScreenReader: 'not-observed',
    modeled, untested, navigation, locale: reviewLocale(locale) };
}

export const failureScales = Object.freeze({
  severity: Object.freeze({ id: 'toy-severity-v1', anchors: Object.freeze(['cosmetic', 'task delayed', 'task blocked']) }),
  occurrence: Object.freeze({ id: 'toy-occurrence-v1', anchors: Object.freeze(['one scripted trial', 'two scripted trials', 'three or more scripted trials']) }),
  detectability: Object.freeze({ id: 'toy-detectability-v1', anchors: Object.freeze(['automatic flag', 'review needed', 'no routine detection']) }),
});

export function rankFailureModes(rows) {
  requireThat(list(rows, 1, 32) && unique(rows.map(row => row?.id)), 'Expected distinct failure modes');
  const ranked = [], pending = [];
  for (const row of rows) {
    requireThat(row?.severityScale === failureScales.severity.id, 'Incompatible severity scale; no comparison');
    requireThat(id(row.id) && text(row.mode) && int(row.severity, 1, 3) && int(row.occurrence, 1, 3) &&
      (row.detectability == null || int(row.detectability, 1, 3)), 'Invalid failure mode rating');
    if (row.detectability == null) pending.push({ id: row.id, reason: 'missing-detectability' });
    else ranked.push({ ...row, priority: row.severity * row.occurrence * row.detectability });
  }
  ranked.sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : 1));
  return { scales: failureScales, ranked, pending };
}

const statuses = { empty: 'No entry', editing: 'Editing', waiting: 'Waiting', failed: 'Save failed', saved: 'Saved', submitted: 'Submitted' };

// Audit snapshots of a fictional state machine; this code does not submit or save anything.
export function auditTransitionTrace({ build, confirmation, steps }) {
  requireThat(id(build) && text(confirmation) && list(steps, 2, 40) && steps[0]?.event === 'initial' &&
    steps[0]?.state === 'empty' && steps[0]?.commits === 0, 'Invalid trace header');
  const reports = [];
  let commits = 0, activations = 0, pendingOperation = null;
  for (const [index, row] of steps.entries()) {
    const prior = steps[index - 1];
    const flags = [];
    requireThat(Object.hasOwn(statuses, row.state) && int(row.commits, 0, 40) && int(row.atMs, 0, 120000) &&
      (!prior || row.atMs >= prior.atMs) && (row.draft === null || id(row.draft)) && text(row.visible) &&
      typeof row.announced === 'string' && typeof row.reducedMotion === 'boolean' && int(row.decorativeMotionMs, 0, 10000), 'Invalid trace snapshot');
    const unchanged = () => prior && row.state === prior.state;
    const waitingBefore = prior?.state === 'waiting';
    switch (row.event) {
      case 'initial': requireThat(index === 0, 'Unexpected initial event'); break;
      case 'edit': if (!['empty', 'editing', 'saved'].includes(prior?.state) || row.state !== 'editing') flags.push('invalid-edit'); break;
      case 'save': case 'upload': case 'retry':
        if (prior?.state !== (row.event === 'retry' ? 'failed' : 'editing') || row.state !== 'waiting') flags.push('invalid-wait');
        else pendingOperation = row.event === 'upload' ? 'upload' : 'save';
        break;
      case 'stall':
        if (!pendingOperation || !waitingBefore || row.state !== 'waiting') flags.push('invalid-stall');
        break;
      case 'cancel':
        if (pendingOperation !== 'upload' || !waitingBefore || row.state !== 'editing' || !prior.draft || row.draft !== prior.draft) flags.push('lost-input-on-cancel');
        pendingOperation = null;
        break;
      case 'reject': case 'interrupt':
        if (pendingOperation !== 'save' || !waitingBefore || row.state !== 'failed' || !prior.draft || row.draft !== prior.draft ||
            row.optimistic !== false || row.rollback !== true) flags.push('missing-rollback');
        pendingOperation = null;
        break;
      case 'save-ack':
        if (pendingOperation !== 'save' || !waitingBefore || row.state !== 'saved') flags.push('invalid-save-ack');
        pendingOperation = null;
        break;
      case 'submit':
        if (row.consent !== true || row.confirmed !== confirmation) {
          if (!unchanged() || row.commits !== commits) flags.push('unguarded-submit');
        } else if (prior?.state !== 'saved' || row.state !== 'waiting') flags.push('invalid-submit');
        else { pendingOperation = 'submit'; activations += 1; }
        break;
      case 'duplicate-submit':
        if (pendingOperation !== 'submit' || !waitingBefore || !unchanged() || row.commits !== commits) flags.push('invalid-duplicate-activation');
        else activations += 1;
        break;
      case 'submit-ack':
        if (pendingOperation !== 'submit' || !waitingBefore || row.state !== 'submitted') flags.push('invalid-submit-ack');
        else commits += 1;
        pendingOperation = null;
        break;
      default: throw new Error('Unknown transition event');
    }
    if (row.commits !== commits) flags.push('unexpected-commit-count');
    if (row.state === 'waiting' && row.progress !== 'indeterminate') flags.push('dishonest-progress');
    if (row.visible !== statuses[row.state] || row.announced !== row.visible) flags.push('incorrect-or-unannounced-status');
    if (['Saved', 'Submitted'].includes(row.visible) && !['saved', 'submitted'].includes(row.state)) flags.push('premature-success');
    if (row.state === 'failed' && (row.recovery?.action !== 'retry' || row.recovery.keyboard !== true)) flags.push('inaccessible-recovery');
    if (row.reducedMotion === true && row.decorativeMotionMs > 0) flags.push('motion-not-reduced');
    reports.push({ index, atMs: row.atMs, event: row.event, state: row.state, expectedStatus: statuses[row.state], flags });
  }
  return { build, evidence: 'synthetic-trace-only', reports, verifiedOneCommitInTrace: activations === 2 && commits === 1 &&
    steps.at(-1).state === 'submitted' && reports.every(row => row.flags.length === 0) };
}

export function checkTransfer({ plan, planSha256, sites }) {
  requireThat(planSha256 === fixtureDigest(plan) && id(plan?.id) && id(plan.calibration) &&
    int(plan.margin, 0, 20) && int(plan.maxRange, 0, 20) && list(plan.sites, 2, 8) && plan.sites.every(id) && unique(plan.sites),
  'Invalid transfer plan pin or limits');
  requireThat(list(sites, plan.sites.length, plan.sites.length) && unique(sites.map(site => site.id)) &&
    sites.every(site => plan.sites.includes(site.id)), 'Expected each declared site exactly once');
  const results = sites.map(({ id: site, context, paired }) => {
    requireThat(['indoor', 'outdoor'].includes(context) && list(paired, 1, 16), 'Invalid site context or samples');
    let offsetSum = 0, n = 0, repeatabilityRange = 0, unitMatches = true;
    for (const { reference, readings, unit } of paired) {
      requireThat(int(reference, -100, 100) && list(readings, 2, 12) && readings.every(value => int(value, -100, 100)) && text(unit), 'Invalid paired readings');
      repeatabilityRange = Math.max(repeatabilityRange, Math.max(...readings) - Math.min(...readings));
      offsetSum += readings.reduce((sum, value) => sum + value - reference, 0);
      n += readings.length;
      unitMatches &&= unit === 'degC';
    }
    return { site, context, n, offsetSum, meanOffset: offsetSum / n, repeatabilityRange, unitMatches,
      passesLocalLimits: unitMatches && Math.abs(offsetSum) <= plan.margin * n && repeatabilityRange <= plan.maxRange };
  });
  const knownSource = results.some(row => row.context === 'indoor' && row.passesLocalLimits);
  const equivalence = knownSource && results.every(row => row.passesLocalLimits);
  return { plan: plan.id, calibration: plan.calibration, planSha256, results,
    pooledMeanOffset: results.reduce((sum, row) => sum + row.offsetSum, 0) / results.reduce((n, row) => n + row.n, 0),
    invariant: results.every(row => row.unitMatches) ? 'retain-degC-reporting-unit-in-fixture' : 'hold-unit-claim',
    calibrationTransfer: equivalence ? 'within-local-fixture-limits' : 'held',
    retestSites: results.filter(row => !row.passesLocalLimits).map(row => row.site),
    retest: equivalence ? null : 'Check paired reference readings and replicate range locally under the destination context against the pinned limits.' };
}

export function checkDiscovery({ plan, planSha256, records }) {
  requireThat(planSha256 === fixtureDigest(plan) && id(plan?.id) && plan.nonGoal === 'judging-eligibility' &&
    int(plan.cutoff, 1, 10) && list(records, 10, 10) && unique(records.map(record => record.id)), 'Invalid discovery plan or case count');
  const rows = records.map(({ id: recordId, title, routed }) => {
    requireThat(id(recordId) && text(title) && ['queue', 'defer'].includes(routed), 'Invalid title router fixture');
    const expected = title.startsWith('Workshop: ') ? 'queue' : 'defer';
    return { id: recordId, expected, routed, match: expected === routed };
  });
  const matched = rows.filter(row => row.match).length;
  return { plan: plan.id, planSha256, nonGoal: plan.nonGoal, disposable: true, cutoff: plan.cutoff, rows, matched,
    disposition: matched < plan.cutoff ? 'reshape' : 'retain-for-discovery-review', productionPromotion: false, eligibilityDecisions: 0 };
}
