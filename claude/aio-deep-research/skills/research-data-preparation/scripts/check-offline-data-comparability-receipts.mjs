import { createHash } from 'node:crypto';

// SHA-256 of the exact UTF-8 JSON serialization supplied by this offline example.
export const digest = serialized => createHash('sha256').update(serialized, 'utf8').digest('hex');
const key = (...values) => JSON.stringify(values);

// Extend candidate lookup with contextual placements and a separate disposition log.
export function catalogReceipt(snapshots, query, note = null) {
  const sources = snapshots.map(({ revision, placements, merges }) => {
    const candidates = placements.filter(row => row.id === query.literal || row.aliases.includes(query.literal))
      .map(({ aliases, ...row }) => ({ ...row, revision }));
    return { revision, sha256: digest(JSON.stringify({ revision, placements, merges })), candidates,
      mergeHistory: merges.filter(row => row.from === query.literal).map(row => ({ ...row, revision })) };
  });
  const candidates = sources.flatMap(s => s.candidates);
  const candidateState = candidates.length === 0 ? 'zero' : candidates.length === 1 ? 'one' : 'multiple';
  if (note !== null) {
    const { start, end } = note.locator;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start ||
        end > query.text.length || query.text.slice(start, end) !== query.literal) {
      throw new Error('Disposition locator does not recover the literal');
    }
  }
  return { original: { ...query }, sources, candidates, candidateState,
    disposition: note ?? { status: 'unreviewed' }, selectedPlacement: null };
}

const factContext = fact => key(fact.tag, fact.period, fact.currency, fact.unit, fact.scope, fact.segment ?? null);
const comparable = (a, b) => a.period === b.period && a.currency === b.currency && a.unit === b.unit;

export function filingReceipt(filings, request) {
  const cohort = filings.filter(f => f.issuer === request.issuer && f.period === request.period);
  const selected = cohort.filter(f => f.accession === request.accession);
  if (selected.length !== 1 || !request.rationale?.trim() || !request.comparison?.trim()) {
    throw new Error('Require exact accession, rationale and comparison');
  }
  const originals = cohort.filter(f => f.amends == null);
  const amendments = cohort.filter(f => f.amends != null);
  const [original] = originals;
  const [amended] = amendments;
  if (originals.length !== 1 || amendments.length !== 1 || amended.amends !== original.accession ||
      amended.accession === original.accession || cohort.some(f =>
        new Set(f.facts.map(factContext)).size !== f.facts.length || f.facts.some(fact =>
          fact.accession !== f.accession || fact.period !== f.period || !Number.isFinite(fact.value)))) {
    throw new Error('Expected one original and linked amendment with distinct fact contexts');
  }
  const restatements = amended.facts.flatMap(after => {
    const before = original.facts.find(f => factContext(f) === factContext(after));
    return before && before.value !== after.value ? [{ before, after, from: original.accession, to: amended.accession }] : [];
  });
  return { filings: cohort, selection: { accession: selected[0].accession, rationale: request.rationale,
    comparison: request.comparison }, restatements };
}

export function segmentTotal(facts, { accession, tag, period, currency, unit, segments }) {
  if (!accession || !segments.length || new Set(segments).size !== segments.length || facts.length !== segments.length ||
      facts.some(f => f.accession !== accession || f.tag !== tag || !comparable(f, { period, currency, unit }) ||
        f.scope !== 'segment' || !Number.isFinite(f.value)) ||
      segments.some(segment => facts.filter(f => f.segment === segment).length !== 1)) {
    return { total: null, reason: 'requires exactly the declared disjoint segments in one context' };
  }
  return { total: facts.reduce((sum, fact) => sum + fact.value, 0), reason: null };
}

export function bridge(cash, earnings, adjustments) {
  if (!comparable(cash, earnings) || cash.scope !== 'consolidated' || earnings.scope !== 'consolidated' ||
      cash.accession !== earnings.accession || adjustments.some(a => !comparable(a, cash) ||
        a.accession !== cash.accession || !a.locator?.trim()) || !cash.locator?.trim() || !earnings.locator?.trim()) {
    return { amount: null, reason: 'incompatible context or untraced adjustment/input' };
  }
  const amount = cash.value + adjustments.reduce((sum, a) => sum + a.value, 0);
  return amount === earnings.value ? { amount, reason: null } : { amount: null, reason: 'bridge does not reconcile' };
}

// Toy 1–5 items A/B/C. The caller provides the decision records, not approval.
export function surveyReceipt(rawBytes, decisions, definition) {
  const raw = JSON.parse(rawBytes);
  const items = ['A', 'B', 'C'];
  if (new Set(raw.map(row => row.id)).size !== raw.length || new Set(decisions.map(d => d.id)).size !== decisions.length ||
      decisions.some(d => !raw.some(r => r.id === d.id && r.attention === 'flag') || !d.reason?.trim()) ||
      !Number.isInteger(definition.minimum) || definition.minimum < 1 || definition.minimum > items.length ||
      definition.reverse !== 'B') throw new Error('Invalid toy scoring rule or exclusion records');
  const eliminated = new Set(decisions.map(d => d.id));
  const cleaned = raw.filter(row => !eliminated.has(row.id)).map(row => {
    const coded = Object.fromEntries(items.map(item => {
      const value = row[item];
      if (value === 'skip' || value === null) return [item, value];
      if (!Number.isInteger(value) || value < 1 || value > 5) throw new Error('Invalid toy response');
      return [item, item === definition.reverse ? 6 - value : value];
    }));
    const answered = Object.values(coded).filter(Number.isInteger);
    return { id: row.id, coded, answered: answered.length, attention: row.attention,
      score: answered.length < definition.minimum ? null : answered.reduce((a, b) => a + b, 0) / answered.length };
  });
  const cleanedBytes = JSON.stringify(cleaned);
  const cleanedSha256 = digest(cleanedBytes);
  return { rawSha256: digest(rawBytes), cleanedBytes, cleanedSha256,
    codebook: { ...definition, structuralSkip: 'skip', accidentalBlank: null, cleanedSha256 },
    attrition: { input: raw.length, rules: [{ rule: 'recorded discretionary attention exclusion', count: decisions.length,
      decisions }], retained: cleaned.length, scored: cleaned.filter(row => row.score !== null).length, cleanedSha256 },
    reliability: { status: 'not-estimated', reason: 'fictional demonstration, no reliability estimate',
      basis: 'complete retained rows only', ids: cleaned.filter(row => row.answered === items.length).map(row => row.id),
      cleanedSha256 } };
}

// Controlled export: the fixture also knows the exact expected derived cell values.
export function measurementReceipt(held, proposed, transform) {
  const expected = held.events.map(({ id, values }) => ({ id, values: values.map(transform) }));
  const matches = key(held.channels) === key(proposed.channels) && key(expected) === key(proposed.events);
  return { raw: held, derived: matches ? { ...proposed, representation: 'transformed' } : null,
    reason: matches ? null : 'channel or transformed event identity mismatch' };
}

export function seriesReceipt(pages, expectedPages, asOf) {
  const numbers = pages.map(p => p.number).sort((a, b) => a - b);
  if (key(numbers) !== key(Array.from({ length: expectedPages }, (_, i) => i + 1))) {
    throw new Error('Incomplete or duplicated page coverage');
  }
  const rows = pages.flatMap(p => p.rows.map(row => ({ ...row, page: p.number })));
  const identity = row => key(row.series, row.observed, row.unit, row.frequency, row.kind, row.transformation);
  if (new Set(rows.map(row => key(identity(row), row.available))).size !== rows.length) {
    throw new Error('Tied availability for one series observation');
  }
  const selected = new Map();
  for (const row of rows) {
    const id = identity(row);
    if (row.available <= asOf && (!selected.has(id) || selected.get(id).available < row.available)) selected.set(id, row);
  }
  return { coverage: pages.map(p => ({ number: p.number, count: p.rows.length, sha256: digest(JSON.stringify(p)) })),
    asOf, selected: [...selected.values()], revisions: rows.map(row => ({ ...row,
      disposition: row.available > asOf ? 'after-cutoff' : selected.get(identity(row)) === row ? 'selected' : 'superseded' })) };
}

// Resample only a caller-provided, exact, complete grid from one series. ISO dates are fixture inputs.
export function resample(rows, grid, policy) {
  const basis = rows[0];
  if (!basis || rows.some(row => ['series', 'unit', 'frequency', 'kind', 'transformation'].some(k => row[k] !== basis[k]))) {
    throw new Error('Incompatible series, units, frequency, kind or transformation');
  }
  const required = { stock: 'last', flow: 'sum' }[basis.kind];
  if (!required || policy !== required || !grid.length || new Set(grid).size !== grid.length ||
      key(rows.map(row => row.observed).sort()) !== key([...grid].sort())) {
    throw new Error('Require explicit stock/flow policy and exact observation grid');
  }
  return { policy, observations: rows, value: policy === 'sum' ? rows.reduce((sum, row) => sum + row.value, 0) :
    rows.find(row => row.observed === [...grid].sort().at(-1)).value };
}
