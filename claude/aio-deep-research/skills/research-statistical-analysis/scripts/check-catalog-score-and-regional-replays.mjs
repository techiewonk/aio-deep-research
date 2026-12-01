import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { reportPathwayEvidence } from './check-owner-fit-held-enrichment.mjs';

export function readFixture() {
  const asset = new URL('../assets/catalog-score-and-regional-replays.md', import.meta.url);
  const text = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
  const blocks = [...text.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one metadata fixture.');
  return JSON.parse(blocks[0][1]);
}

const sha = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const pin = data => ({ revision: data.revision, sha256: sha(data) });
const label = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/u.test(value);
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function uniqueLabels(items, maximum) {
  return Array.isArray(items) && items.length > 0 && items.length <= maximum &&
    [...items].every(label) && new Set(items).size === items.length;
}

export function replayCatalogs({ list, catalogs }) {
  check(catalogs.length === 2 && uniqueLabels(catalogs.map(c => c.name), 2), 'Expected two named catalogs.');
  const reports = catalogs.map(({ name, mapping, library, background }) =>
    ({ name, ...reportPathwayEvidence({ list, mapping, library, background }) }));
  const computed = reports.filter(row => row.status === 'computed').length;
  const figure = [`Catalog results: ${computed}/${reports.length} computed`, ...reports.flatMap(report => [
    `${report.name} | ${report.lineage.background.revision} (N=${report.eligibleBackgroundSize}) | ${report.status}`,
    ...(report.status === 'computed'
      ? report.table.map(row => `  ${row.pathway}: adjusted p=${row.adjustedP}`)
      : ['  Results withheld: insufficient coverage']),
  ])].join('\n');
  return { reports, figure };
}

export function scoreMatrix({ matrix, set }) {
  check(label(matrix.revision) && uniqueLabels(matrix.columns, 16), 'Invalid matrix columns or revision.');
  check(label(set.revision) && uniqueLabels(set.markers, 16), 'Invalid marker set.');
  const rows = set.markers.map(marker => {
    check(Object.hasOwn(matrix.rows, marker), 'Missing marker row.');
    const row = matrix.rows[marker];
    check(Array.isArray(row) && row.length === matrix.columns.length &&
      [...row].every(x => Number.isInteger(x) && x >= 0 && x <= 10), 'Invalid marker row.');
    return row;
  });
  const score = {
    revision: 'relative-score-r1', matrix: pin(matrix), set: pin(set),
    method: 'mean-of-selected-rows', scale: 'relative-toy-score',
    cells: matrix.columns.map((id, i) => ({ id, value: rows.reduce((sum, row) => sum + row[i], 0) / rows.length })),
  };
  return { score, pins: { score: pin(score), set: pin(set) } };
}

function alignedScores(score, pins, labels) {
  check(pins?.score?.revision === score.revision && pins.score.sha256 === sha(score), 'Score pin mismatch.');
  check(pins.set?.revision === score.set.revision && pins.set.sha256 === score.set.sha256, 'Set pin mismatch.');
  const byId = new Map(score.cells.map(({ id, value }) => [id, value]));
  check(Array.isArray(labels) && labels.length === byId.size &&
    uniqueLabels(labels.map(row => row?.id), 16) && labels.every(row => byId.has(row.id)),
    'Missing, duplicate or mismatched sample labels.');
  return labels.map(({ id, group }) => ({ id, group, value: byId.get(id) }));
}

export function contrastScores(score, pins, labels) {
  const rows = alignedScores(score, pins, labels);
  check(rows.every(row => row.group === 'first' || row.group === 'second'), 'Invalid contrast group label.');
  const groups = ['first', 'second'].map(group => {
    const members = rows.filter(row => row.group === group);
    check(members.length > 0, 'Missing contrast group.');
    return { group, ids: members.map(row => row.id), mean: members.reduce((sum, row) => sum + row.value, 0) / members.length };
  });
  return { pins, groups, difference: groups[1].mean - groups[0].mean };
}

export function renderScores(score, pins, labels) {
  const cells = alignedScores(score, pins, labels).map(({ id, value }) => ({
    id, value, method: score.method, scale: score.scale, setRevision: score.set.revision,
  }));
  const glyph = value => value < 4 ? '.' : value < 6 ? ':' : value < 8 ? '+' : '#';
  const heatmap = ['Relative toy scores | . <4 | : 4–<6 | + 6–<8 | # 8–10',
    ...cells.map(({ id, value }) => `${id} ${glyph(value)} ${value}`)].join('\n');
  return { pins, cells, heatmap };
}

function maximum(points) {
  return points.reduce((best, point) => point.value > best.value ? point : best);
}

export function replayRegions(regions) {
  check(Array.isArray(regions) && regions.length === 2 && uniqueLabels(regions.map(r => r.region), 2),
    'Expected two distinct regions.');
  const estimates = regions.map(({ region, term, meaning, start, values }) => {
    check(label(term) && label(meaning) && Number.isSafeInteger(start) && start >= 0 &&
      Array.isArray(values) && values.length >= 3 && values.length <= 16 &&
      Number.isSafeInteger(start + values.length - 1) &&
      [...values].every(v => Number.isInteger(v) && v >= 0 && v <= 100), 'Invalid series metadata.');
    const points = values.map((value, i) => ({ offset: start + i, value }));
    const peak = maximum(points);
    const i = peak.offset - start;
    const isolatedSurge = i > 0 && i < values.length - 1 &&
      peak.value - Math.max(values[i - 1], values[i + 1]) >= 10;
    const leaveOneOut = points.map(removed => maximum(points.filter(p => p !== removed)).offset);
    return { region, term, meaning, window: [start, start + values.length - 1], peak, isolatedSurge,
      uncertainty: { method: 'delete-one-peak-offset-sensitivity', range: [Math.min(...leaveOneOut), Math.max(...leaveOneOut)] } };
  });
  const [a, b] = estimates;
  const blockers = [];
  if (a.meaning !== b.meaning) blockers.push('different-meaning-codes');
  if (a.window.some((edge, i) => edge !== b.window[i])) blockers.push('unequal-windows');
  return { estimates, cutoff: { value: null, status: blockers.length ? 'withheld' : 'not-estimated', blockers } };
}
