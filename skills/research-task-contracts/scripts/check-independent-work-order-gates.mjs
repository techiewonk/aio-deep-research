// Read-only gate accounting for bounded JSON-compatible records. No check is dispatched here.
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const list = (value, min = 0) => Array.isArray(value) && value.length >= min && value.length <= 32;

function requireGate(condition, message) {
  if (!condition) throw new TypeError(message);
}

function index(rows, key, validate, label) {
  requireGate(list(rows), `Invalid ${label} list`);
  const map = new Map();
  for (const row of rows) {
    requireGate(validate(row) && !map.has(row[key]), `Invalid or duplicate ${label}`);
    map.set(row[key], row);
  }
  return map;
}

const checkPin = row => id(row?.checkId) && id(row.toolId) && sha(row.revisionSha256) && sha(row.evidenceSha256);
const samePin = (a, b) => a.checkId === b.checkId && a.toolId === b.toolId &&
  a.revisionSha256 === b.revisionSha256 && a.evidenceSha256 === b.evidenceSha256;

export function checkIndependentWorkOrderGates(plan, selectedNativeToolIds) {
  requireGate(plan?.schemaVersion === 1 && sha(plan.workflowSha256), 'Invalid workflow pin');
  requireGate(list(selectedNativeToolIds, 1) && [...selectedNativeToolIds].every(id) &&
    new Set(selectedNativeToolIds).size === selectedNativeToolIds.length, 'Invalid native tool selection');
  const tools = new Set(selectedNativeToolIds);
  const checks = index(plan.checks, 'checkId', row => checkPin(row) && tools.has(row.toolId) &&
    ['work-order', 'independent'].includes(row.scope), 'check');
  const orders = index(plan.workOrders, 'orderId', row => id(row?.orderId) && sha(row.revisionSha256) &&
    sha(row.actionSha256) && list(row.checkIds, 1) && new Set(row.checkIds).size === row.checkIds.length &&
    [...row.checkIds].every(checkId => checks.get(checkId)?.scope === 'work-order'), 'work order');
  const owners = new Set();
  for (const order of orders.values()) for (const checkId of order.checkIds) {
    requireGate(!owners.has(checkId), 'Check has multiple work orders');
    owners.add(checkId);
  }
  requireGate([...checks.values()].every(check => check.scope === 'independent' || owners.has(check.checkId)),
    'Work-order check has no owner');

  const receipts = index(plan.receipts, 'checkId', row => checkPin(row) && checks.has(row.checkId) &&
    ['pass', 'fail'].includes(row.status), 'receipt');
  const decisions = index(plan.releaseDecisions, 'orderId', row => id(row?.orderId) && orders.has(row.orderId) &&
    id(row.decisionId) && ['approved', 'denied'].includes(row.outcome) && sha(row.workflowSha256) &&
    sha(row.orderRevisionSha256) && sha(row.actionSha256), 'release decision');
  requireGate(new Set([...decisions.values()].map(row => row.decisionId)).size === decisions.size,
    'Duplicate release decision identity');
  const decisionPins = new Map([...decisions].map(([orderId, row]) => {
    requireGate(list(row.checks, 1), 'Missing decision check pins');
    return [orderId, index(row.checks, 'checkId', checkPin, 'decision check pin')];
  }));

  function receiptState(check) {
    const receipt = receipts.get(check.checkId);
    if (!receipt) return 'missing';
    return samePin(receipt, check) ? receipt.status : 'stale';
  }

  return {
    workOrders: [...orders.values()].map(order => {
      const required = order.checkIds.map(checkId => checks.get(checkId));
      const checkStates = required.map(check => ({ checkId: check.checkId, status: receiptState(check) }));
      const decision = decisions.get(order.orderId);
      const pins = decisionPins.get(order.orderId);
      const exact = decision && decision.workflowSha256 === plan.workflowSha256 &&
        decision.orderRevisionSha256 === order.revisionSha256 && decision.actionSha256 === order.actionSha256 &&
        pins.size === required.length && required.every(check => pins.has(check.checkId) && samePin(pins.get(check.checkId), check));
      const decisionState = !decision ? 'awaiting-decision' : !exact ? 'stale-decision' :
        decision.outcome === 'denied' ? 'denial-recorded' :
        checkStates.some(({ status }) => status !== 'pass') ? 'checks-not-satisfied' : 'approval-bound';
      return { orderId: order.orderId, decisionState, boundDecisionId: exact ? decision.decisionId : null, checkStates };
    }),
    independentChecks: [...checks.values()].filter(check => check.scope === 'independent').map(check => {
      const status = receiptState(check);
      return { checkId: check.checkId, toolId: check.toolId, state: status === 'pass' ? 'pass-recorded' : 'eligible' };
    }),
  };
}
