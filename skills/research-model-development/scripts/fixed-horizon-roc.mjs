// Fixed-horizon toy ROC: only when every record has a known binary endpoint.
export function fixedHorizonRoc(rows, horizon) {
  if (new Set(rows.map(row => row.subject)).size !== rows.length) return { status: 'blocked', reason: 'repeated-subject' };
  if (!Number.isFinite(horizon) || horizon <= 0 || rows.some(row => !Number.isFinite(row.time) || row.time < 0 ||
      !Number.isFinite(row.score) || !['interest', 'competing', 'censored'].includes(row.event))) {
    return { status: 'blocked', reason: 'invalid-input' };
  }
  const endpoints = rows.map(({ subject, event, time }) => ({ subject, event,
    label: time > horizon ? 'observed-negative' : event === 'interest' ? 'case' :
      event === 'competing' ? 'competing' : time === horizon ? 'observed-negative' : 'unknown' }));
  const n = endpoints.filter(row => row.label === 'case').length;
  if (endpoints.some(row => row.label === 'unknown') || n === 0 || n === rows.length) {
    return { status: 'withheld', endpoints, auc: null, roc: null };
  }
  const roc = [{ fpr: 0, tpr: 0 }];
  for (const threshold of [...new Set(rows.map(row => row.score))].sort((a, b) => b - a)) {
    let tp = 0, fp = 0;
    for (const [i, row] of rows.entries()) if (row.score >= threshold) {
      if (endpoints[i].label === 'case') tp++;
      else fp++;
    }
    roc.push({ threshold, fpr: fp / (rows.length - n), tpr: tp / n });
  }
  const auc = roc.slice(1).reduce((area, point, i) => area + (point.fpr - roc[i].fpr) * (point.tpr + roc[i].tpr) / 2, 0);
  return { status: 'toy-rank-only', endpoints, roc, auc };
}
