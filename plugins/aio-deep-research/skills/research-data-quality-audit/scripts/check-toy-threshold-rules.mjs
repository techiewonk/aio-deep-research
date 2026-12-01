export function ruleReceipt(records, ruleset) {
  if (!ruleset?.revision) return { status: 'rules-unassessed' };
  return { revision: ruleset.revision, outcomes: records.flatMap(record => ruleset.rules.map(rule => {
    const value = record[rule.field];
    const assessed = Number.isFinite(value) && Number.isFinite(rule.threshold) && ['at-least', 'above'].includes(rule.operator);
    const triggered = rule.operator === 'at-least' ? value >= rule.threshold : value > rule.threshold;
    return { id: record.id, rule: rule.id, result: !assessed ? 'indeterminate' : triggered ? 'triggered' : 'not-triggered' };
  })) };
}
