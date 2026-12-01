import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

// Pin the UTF-8 JSON serialization (including key order) of a plain JSON fixture.
export const fixtureDigest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const token = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9-]{0,31}$/.test(value);
const number = value => Number.isFinite(value) && Math.abs(value) <= 1e6;
const unique = values => new Set(values).size === values.length;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const pin = (input, expected) => requireThat(/^[a-f0-9]{64}$/.test(expected ?? '') &&
  fixtureDigest(input) === expected, 'Fixture digest mismatch');
const usable = values => values.filter(value => value !== null);
const percent = (n, d) => d === 0 ? null : 100 * n / d;
const mean = values => values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

function cohortRows(cohort, expected) {
  pin(cohort, expected);
  const { schemaVersion, kind, levels, rows } = cohort;
  requireThat(schemaVersion === 1 && kind === 'fictional-cohort' && Array.isArray(levels) &&
    levels.length >= 1 && levels.length <= 12 && levels.every(token) && unique(levels) &&
    Array.isArray(rows) && rows.length >= 2 && rows.length <= 100 &&
    rows.every(row => row && token(row.id) && ['A', 'B'].includes(row.arm) &&
      [row.minutes, row.points].every(v => v === null || number(v)) &&
      (row.tray === null || levels.includes(row.tray))) && unique(rows.map(row => row.id)) &&
    ['A', 'B'].every(arm => rows.some(row => row.arm === arm)), 'Invalid fictional cohort');
  return rows;
}

function summarize(rows, levels) {
  const total = rows.length;
  const fields = Object.fromEntries(['minutes', 'points', 'tray'].map(field => {
    const values = usable(rows.map(row => row[field]));
    const n = values.length;
    const counts = { total, usable: n, missing: total - n, missingPctOfTotal: percent(total - n, total) };
    return [field, field === 'tray' ? { ...counts, levels: levels.map(level => {
      const count = values.filter(value => value === level).length;
      return { level, count, denominator: n, pctOfUsable: percent(count, n) };
    }) } : { ...counts, mean: mean(values) }];
  }));
  const pairs = rows.filter(row => row.minutes !== null && row.points !== null);
  const pairN = pairs.length;
  const x = mean(pairs.map(row => row.minutes));
  const y = mean(pairs.map(row => row.points));
  const xx = pairs.reduce((sum, row) => sum + (row.minutes - x) ** 2, 0);
  const yy = pairs.reduce((sum, row) => sum + (row.points - y) ** 2, 0);
  const xy = pairs.reduce((sum, row) => sum + (row.minutes - x) * (row.points - y), 0);
  return { total, fields, correlation: { pair: 'minutes:points', pairN,
    pearsonR: pairN < 2 || xx === 0 || yy === 0 ? null : xy / Math.sqrt(xx * yy) } };
}

const scopes = ['pooled', 'A', 'B'];
const fmt = value => value === null ? 'NA' : value.toFixed(2);

export function baselineTable(cohort, expected) {
  const rows = cohortRows(cohort, expected);
  const groups = Object.fromEntries(scopes.map(scope => [scope,
    summarize(rows.filter(row => scope === 'pooled' || row.arm === scope), cohort.levels)]));
  const lines = ['| Scope | Field | Total N | Usable N | Missing n (% of total) | Summary |',
    '| --- | --- | ---: | ---: | ---: | --- |'];
  for (const [scope, { fields }] of Object.entries(groups)) {
    for (const [field, values] of Object.entries(fields)) {
      const detail = field === 'tray' ? values.levels.map(level =>
        `${level.level}: ${level.count}/${level.denominator} (${fmt(level.pctOfUsable)}% of usable)`.replace('NA%', 'NA')).join('; ') :
        `mean ${fmt(values.mean)}`;
      const pct = values.missingPctOfTotal === null ? 'NA' : `${fmt(values.missingPctOfTotal)}%`;
      lines.push(`| ${scope} | ${field} | ${values.total} | ${values.usable} | ${values.missing} (${pct}) | ${detail} |`);
    }
  }
  lines.push('', 'Pairwise Pearson correlation for minutes and points (jointly usable rows only):');
  for (const [scope, { correlation }] of Object.entries(groups)) {
    lines.push(`- ${scope}: pairwise correlation N = ${correlation.pairN}, r = ${fmt(correlation.pearsonR)}`);
  }
  return { ledgerSha256: expected, groups, markdown: [...lines, '', `Ledger SHA-256: ${expected}`].join('\n') };
}

export function baselineCallout(cohort, expected, { scope, level, language }) {
  const { groups } = baselineTable(cohort, expected);
  requireThat(scopes.includes(scope) && ['en', 'zh'].includes(language), 'Unsupported callout scope or language');
  const cell = groups[scope].fields.tray.levels.find(item => item.level === level);
  requireThat(cell && cell.denominator > 0, 'No usable denominator for callout');
  const { count, denominator, pctOfUsable } = cell;
  const ratio = `${count}/${denominator} (${fmt(pctOfUsable)}%)`;
  const text = language === 'en'
    ? `Table 1: ${scope}, ${level} accounts for ${ratio} of usable tray records.`
    : `表 1：${scope} 中，${level} 占托盘非缺失记录的 ${ratio}。`;
  return { ledgerSha256: expected, scope, level, language, count, denominator, pctOfUsable, text };
}

export function auditCallout(cohort, expected, callout) {
  requireThat(isDeepStrictEqual(callout, baselineCallout(cohort, expected, callout)), 'Callout disagrees with ledger-bound cell');
}

// Both columns are supplied results; neither estimation nor inference runs here.
export function modelReview(ledger, expected, cohort, cohortExpected) {
  pin(ledger, expected);
  const rows = cohortRows(cohort, cohortExpected);
  const { schemaVersion, kind, cohortSha256, models, terms, comparisonGroup } = ledger;
  requireThat(schemaVersion === 1 && kind === 'fictional-model-review' && cohortSha256 === cohortExpected &&
    token(comparisonGroup) && Array.isArray(terms) && terms.length === 2 && terms.every(token) && unique(terms) &&
    Array.isArray(models) && models.length === 2, 'Invalid model ledger or comparison group');
  const known = new Map(rows.map(row => [row.id, row]));
  const columns = models.map((model, i) => {
    const { id, sampleIds, n, estimator, fixedEffects, fitR2, uncertainty, results } = model;
    requireThat(token(id) && ['OLS', 'IV'].includes(estimator) && token(fixedEffects) &&
      Number.isFinite(fitR2) && fitR2 <= 1 && Array.isArray(sampleIds) && sampleIds.length >= 2 &&
      sampleIds.length <= rows.length && n === sampleIds.length && unique(sampleIds) &&
      sampleIds.every(id => known.has(id)), 'Invalid model or sample membership');
    requireThat(uncertainty && (uncertainty.basis === 'robust' || (uncertainty.basis === 'clustered' &&
      token(uncertainty.clusterBy) && Number.isInteger(uncertainty.clusterCount) &&
      uncertainty.clusterCount >= 2 && uncertainty.clusterCount <= n)), 'Missing or invalid uncertainty/cluster metadata');
    requireThat(Array.isArray(results) && results.length === terms.length && results.every((result, j) =>
      result && result.term === terms[j] && number(result.estimate) && number(result.se) && result.se > 0 &&
      Number.isFinite(result.p) && result.p >= 0 && result.p <= 1), 'Invalid coefficient, SE or supplied p');
    const basis = uncertainty.basis === 'robust' ? 'robust SE' :
      `clustered SE by ${uncertainty.clusterBy} (${uncertainty.clusterCount} clusters)`;
    const sampleRows = sampleIds.map(id => known.get(id));
    const balance = Object.fromEntries(['A', 'B'].map(arm => {
      const armRows = sampleRows.filter(row => row.arm === arm);
      const { total, fields } = summarize(armRows, cohort.levels);
      return [arm, { total, usableMinutes: fields.minutes.usable, meanMinutes: fields.minutes.mean }];
    }));
    return { panel: i === 0 ? 'A' : 'B', id, n, estimator, fixedEffects, fitR2, basis, balance,
      coefficients: results.map(({ term, estimate, se, p }) => ({ term, estimate, se, p, mark: p < 0.05 ? '*' : '' })) };
  });
  requireThat(unique(columns.map(column => column.id)), 'Duplicate model ID');
  const right = new Set(models[1].sampleIds);
  const overlapN = models[0].sampleIds.filter(id => right.has(id)).length;
  const equalSamples = overlapN === columns[0].n && overlapN === columns[1].n;
  const sampleNote = equalSamples ? `Identical samples (N=${overlapN}).` :
    `Different samples (A N=${columns[0].n}, B N=${columns[1].n}; overlap N=${overlapN}).`;
  const notes = [`Comparison group: ${comparisonGroup}.`, sampleNote,
    ...columns.map(c => `Panel ${c.panel}: ${c.estimator}; ${c.basis}; fixed effects: ${c.fixedEffects}.`),
    '* means supplied p below 0.05.'];
  const table = { ledgerSha256: expected, cohortSha256: cohortExpected, columns, overlapN, notes };
  const panels = columns.map(({ panel, id, n, basis, coefficients }) =>
    ({ ledgerSha256: expected, panel, id, n, basis, points: coefficients.map(({ term, estimate, se }) => ({ term, estimate, se })) }));
  const row = (...cells) => `${cells.join(' & ')} \\\\`;
  const tex = ['\\begin{tabular}{lrr}', row('Panel', ...columns.map(c => `${c.panel}: ${c.id}`)), '\\hline',
    ...terms.flatMap((term, j) => [row(term, ...columns.map(c => `${fmt(c.coefficients[j].estimate)}${c.coefficients[j].mark}`)),
      row('SE', ...columns.map(c => `(${fmt(c.coefficients[j].se)})`))]),
    row('N', ...columns.map(c => c.n)), row('Fit R-squared', ...columns.map(c => fmt(c.fitR2))),
    '\\end{tabular}', '\\par', ...notes.map(note => `${note} \\par`)].join('\n');
  return { table, panels, tex };
}

export function auditModelReview(ledger, expected, cohort, cohortExpected, candidate) {
  const reference = modelReview(ledger, expected, cohort, cohortExpected);
  requireThat(isDeepStrictEqual(candidate?.table, reference.table), 'Model table disagrees with pinned results or notes');
  requireThat(isDeepStrictEqual(candidate?.panels, reference.panels), 'Companion panel disagrees with pinned results');
  requireThat(candidate?.tex === reference.tex, 'LaTeX text differs from the ledger-bound rendering');
}
