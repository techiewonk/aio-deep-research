const finite = Number.isFinite;
const declared = value => typeof value === 'string' && value.trim() !== '';

export const SCORE_SETTINGS = Object.freeze({ revision: 'bins-l1-v1', axisUnit: 'toy-bin',
  preprocessing: 'sum-normalize', metric: 'one-minus-half-L1', ambiguityMargin: 0.15, bins: 3 });

export function rankToyProfiles(query, references) {
  const settings = SCORE_SETTINGS;
  const excluded = [];
  const usable = [];
  const ids = new Set();
  for (const r of [query, ...references]) {
    if (!declared(r.id) || !declared(r.revision) || !['predicted', 'observed'].includes(r.kind) || ids.has(r.id)) {
      throw new Error('each profile requires unique ID, revision and kind');
    }
    ids.add(r.id);
    const lineage = { id: r.id, revision: r.revision, kind: r.kind };
    const bins = Array.isArray(r.bins) ? [...r.bins] : [];
    const valid = bins.length === settings.bins && bins.every(x => finite(x) && x >= 0);
    const sum = valid ? bins.reduce((a, b) => a + b, 0) : 0;
    if (!finite(sum) || sum <= 0) {
      excluded.push({ ...lineage, reason: 'unusable-bins' });
    } else usable.push({ ...lineage, normalized: r.bins.map(x => x / sum) });
  }
  const q = usable.find(r => r.id === query.id);
  const candidates = usable.filter(r => r.id !== query.id);
  const score = (a, b) => 1 - a.normalized.reduce((d, x, i) => d + Math.abs(x - b.normalized[i]), 0) / 2;
  const matrix = usable.map(a => usable.map(b => score(a, b)));
  const ranked = q ? candidates.map(({ normalized, ...r }) => ({ ...r, score: score(q, { normalized }) }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)) : [];
  const nearTie = ranked.length > 1 && ranked[0].score - ranked[1].score <= settings.ambiguityMargin;
  return { settings, matrixIds: usable.map(r => r.id), matrix, ranked, excluded, nearTie, assignment: 'unresolved' };
}
