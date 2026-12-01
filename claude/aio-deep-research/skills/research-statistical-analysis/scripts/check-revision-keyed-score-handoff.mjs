export function alignScores(s, labels, render = s.render) {
  const { columns, method, setRevision, scoreRevision, contrast } = s;
  const revisionsMatch = [contrast, render].every(r => r.setRevision === setRevision && r.scoreRevision === scoreRevision);
  const byId = new Map(labels);
  const ids = columns.map(([id]) => id);
  const idsMatch = new Set(ids).size === ids.length && byId.size === labels.length && byId.size === ids.length && ids.every(id => byId.has(id));
  const findings = [...(idsMatch ? [] : ['label-id-mismatch']), ...(revisionsMatch ? [] : ['revision-mismatch'])];
  return { findings, contrast, render, scores: findings.length ? null : columns.map(([id, score]) => ({
    id, score, label: byId.get(id), method, setRevision, scoreRevision,
  })) };
}
