import { unique } from './toy-round-trip-comparison-helpers.mjs';

const canon = text => text.trim().toLowerCase().replace(/\s+/g, ' ');
export function observationReceipt(rows, policy, overrides = []) {
  const template = new Set(policy.boilerplate.map(canon));
  const byText = new Map(), byDay = new Map();
  const boilerplate = [], timingUnassessed = [];
  for (const row of rows) {
    const validDay = typeof row.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.day) &&
      Number.isFinite(Date.parse(row.day)) && new Date(row.day).toISOString().startsWith(row.day);
    if (validDay) byDay.set(row.day, [...(byDay.get(row.day) ?? []), row.id]);
    else timingUnassessed.push(row.id);
    const key = canon(row.text);
    if (template.has(key)) boilerplate.push(row.id);
    else if (key) byText.set(key, [...(byText.get(key) ?? []), row.id]);
  }
  const copies = [...byText.values()].filter(group => group.length > 1);
  const bursts = [...byDay.values()].filter(group => group.length >= policy.burstMin);
  const burstIds = new Set(bursts.flat());
  return { copies, bursts, overlap: copies.flat().filter(id => burstIds.has(id)), boilerplate, timingUnassessed,
    overrides: overrides.filter(item => typeof item.reason === 'string' && item.reason.trim()).map(({ id, decision, reason }) => ({ id, decision, reason })) };
}

export function curationReceipt(rows, { forbidden, nearMinimum }) {
  const quarantined = rows.filter(row => row.text.includes(forbidden));
  const eligible = rows.filter(row => !quarantined.includes(row));
  const keys = eligible.map(row => canon(row.text));
  const words = keys.map(key => new Set(key.split(' ').filter(Boolean)));
  const parent = eligible.map((_, i) => i);
  function root(i) { while (i !== parent[i]) i = parent[i]; return i; }
  const pairs = [];
  for (let i = 0; i < eligible.length; i++) for (let j = i + 1; j < eligible.length; j++) {
    const union = new Set([...words[i], ...words[j]]).size;
    const similarity = union === 0 ? 0 : [...words[i]].filter(w => words[j].has(w)).length / union;
    const match = keys[i] && keys[i] === keys[j] ? 'exact' : union && similarity >= nearMinimum ? 'near' : null;
    if (match) { parent[root(j)] = root(i); pairs.push({ ids: [eligible[i].id, eligible[j].id], match }); }
  }
  const grouped = new Map();
  eligible.forEach((row, i) => { const k = root(i); grouped.set(k, [...(grouped.get(k) ?? []), row]); });
  const families = [...grouped.values()];
  return { quarantined: quarantined.map(r => r.id), retained: families.map(([r]) => r.id), duplicates: families.flatMap(f => f.slice(1).map(r => r.id)),
    leakingFamilies: families.filter(f => unique(f.map(r => r.split)).length > 1).map(f => f.map(r => r.id)), pairs };
}
