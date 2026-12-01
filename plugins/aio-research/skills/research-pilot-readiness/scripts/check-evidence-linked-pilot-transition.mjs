// Offline model for the readiness-gate exercise, not an authorization check.
import { createHash } from 'node:crypto';

const rules = {
  coverage: { unit: 'percent', direction: 'min', treatment: 'veto' },
  error: { unit: 'ratio', direction: 'max', treatment: 'repair' },
  compute: { unit: 'compute-second', direction: 'max', treatment: 'veto' },
};
const within = (id, value) => Number.isFinite(value) && value >= 0 && (
  id === 'coverage' ? value <= 100 : id === 'error' ? value <= 1 : Number.isSafeInteger(value)
);
const nonblank = text => typeof text === 'string' && text.trim().length > 0;
const action = {
  disqualified: 'stop this transition and return to scoping',
  repairable: 'repair the fixture and rerun the same check',
  insufficient: 'obtain the missing measurement and reassess',
  pass: 'queue the next fixture stage for review',
};

export function evaluateGate(plan, stage1Bytes, plannedStage2) {
  if (typeof stage1Bytes !== 'string') throw new TypeError('expected exact stage 1 JSON text');
  const source = JSON.parse(stage1Bytes);
  if (!nonblank(source.id) || source.stage !== 1 || !within('compute', plannedStage2) || plannedStage2 === 0) {
    throw new TypeError('invalid stage transition');
  }
  const checks = Object.entries(rules).map(([id, rule]) => {
    const declared = plan[id];
    if (declared?.unit !== rule.unit || declared.direction !== rule.direction ||
        declared.treatment !== rule.treatment || !within(id, declared.limit) || !nonblank(declared.rationale)) {
      throw new TypeError(`invalid ${id} threshold domain, direction, treatment or rationale`);
    }
    if (!Object.hasOwn(source, id)) return { id, status: 'insufficient', locator: null };
    const measurement = source[id];
    if (measurement?.unit !== rule.unit || !within(id, measurement.value)) {
      throw new TypeError(`invalid ${id} measurement unit or value`);
    }
    const compared = measurement.value + (id === 'compute' ? plannedStage2 : 0);
    if (!within(id, compared)) throw new TypeError(`invalid ${id} total`);
    const pass = rule.direction === 'min' ? compared >= declared.limit : compared <= declared.limit;
    return { id, status: pass ? 'pass' : rule.treatment === 'veto' ? 'disqualified' : 'repairable',
      compared, locator: `${source.id}#/${id}` };
  }).map(check => ({ ...check, nextAction: action[check.status] }));
  const status = Object.keys(action).find(key => key !== 'pass' && checks.some(check => check.status === key)) ?? 'pass';
  return {
    stage: 2, status, checks, blockers: checks.filter(check => check.status !== 'pass').map(check => check.id),
    plannedStage2, nextAction: action[status], advancementAllowed: status === 'pass',
    source: { id: source.id, bytes: stage1Bytes, sha256: createHash('sha256').update(stage1Bytes, 'utf8').digest('hex') },
    liveWorkAuthorized: false,
  };
}
