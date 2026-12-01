import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as legacy from '../../../skills/research-evidence-synthesis/scripts/build-evidence-item-report.mjs';
import { buildEvidenceReport } from '../../../skills/research-evidence-synthesis/scripts/build-evidence-item-report.mjs';

const nested = { turns: [0, { solved: false }], note: '[route](#ghost) | <tag>' };
const field = (name, value, uncertaintyMarker) => uncertaintyMarker === undefined ? { name, value } : { name, value, uncertaintyMarker };
function fixture() {
  return {
    schemaVersion: 1,
    schema: {
      categories: [{ name: 'Maze', aliases: ['迷宫', '路径谜题'] }, { name: 'Grid', aliases: [] }],
      fields: [{ name: 'Moves', aliases: ['步数'] }, { name: 'Tiles', aliases: ['格数'] }, { name: 'Route', aliases: [] }],
      contentsMetrics: ['Tiles', 'Moves'], uncertaintyMarkers: ['待确认'], hideUncertain: true,
    },
    items: [
      { id: 'p2', category: '迷宫', fields: [field('步数', 4), field('格数', 12), field('Route', nested), field('route', 'retain me')] },
      { id: 'p1', category: '路径谜题', fields: [field('Moves', 971, '待确认'), field('Tiles', 0), field('moves', 14)] },
      { id: 'p3', category: 'Grid', fields: [field('Tiles', 7), field('Moves', 3)] },
      { id: 'p4', category: 'maze', fields: [field('Moves', 2)] },
    ],
  };
}

const anchors = markdown => [...markdown.matchAll(/<a id="([^"]+)"><\/a>/g)].map(m => m[1]);
const links = markdown => [...markdown.matchAll(/\[([^\]]+)\]\(#([^)]+)\)/g)].map(([, label, anchor]) => [label, anchor]);

function consolidated(result) {
  assert.deepEqual(result.items.map(i => [i.id, i.category]), [['p2', 'Maze'], ['p1', 'Maze'], ['p3', 'Grid'], ['p4', null]]);
  assert.deepEqual(result.normalization.filter(e => e.type === 'unknown-category'), [
    { id: 'p4', anchor: 'item-p4', type: 'unknown-category', original: 'maze', canonical: null },
  ]);
  assert.deepEqual(result.normalization.filter(e => e.type === 'field-alias').map(e => [e.id, e.original, e.canonical]), [
    ['p2', '步数', 'Moves'], ['p2', '格数', 'Tiles'],
  ]);
  assert.equal(result.items[1].fields.find(f => f.originalName === 'moves').canonical, null);
  assert.match(result.markdown, /Category: Unknown \(maze\)/);
  const [main, appendix] = result.markdown.split('## Uncertainty appendix');
  assert.doesNotMatch(main, /971|待确认/);
  assert.match(appendix, /\[p1\]\(#item-p1\): Moves — uncertain \(待确认\); hidden; recorded value: 971/);
  assert.doesNotMatch(appendix, /\[p[234]\]/);
  assert.ok(anchors(main).includes('item-p1'));
}

test('localized category aliases and uncertainty marker preserve original rows and linked uncertainty', () => {
  const input = fixture();
  const result = buildEvidenceReport(input);
  assert.deepEqual(result.items.map(i => i.original), input.items);
  assert.notStrictEqual(result.items[0].original, input.items[0]);
  assert.deepEqual(result.normalization.filter(e => e.type === 'category-alias').map(e => [e.id, e.original, e.canonical]), [
    ['p2', '迷宫', 'Maze'], ['p1', '路径谜题', 'Maze'],
  ]);
  assert.deepEqual(result.uncertainty.map(e => [e.id, e.marker, e.value]), [['p1', '待确认', 971]]);
  consolidated(result);
});

test('exact metric aliases and unknown category retain stable per-item anchors on reordering', () => {
  const input = fixture();
  const result = buildEvidenceReport(input);
  assert.match(result.markdown, /\| \[p2\]\(#item-p2\) \| 12 \| 4 \|/);
  assert.deepEqual(anchors(result.markdown), ['item-p2', 'item-p1', 'item-p3', 'item-p4']);
  input.items.reverse();
  assert.deepEqual(anchors(buildEvidenceReport(input).markdown), ['item-p4', 'item-p3', 'item-p1', 'item-p2']);
  consolidated(result);
});

test('three valid items and two selected metrics preserve explicit hidden uncertainty', () => {
  const input = fixture();
  const result = buildEvidenceReport(input);
  assert.equal(result.items.filter(i => i.category !== null).length, 3);
  assert.match(result.markdown, /\| Item \| Tiles \| Moves \|\n\| --- \| --- \| --- \|/);
  assert.match(result.markdown, /\| \[p1\]\(#item-p1\) \| 0 \| — \|/);
  assert.deepEqual(result.uncertainty, [{ id: 'p1', anchor: 'item-p1', originalName: 'Moves', canonical: 'Moves',
    value: 971, status: 'uncertain', hidden: true, marker: '待确认' }]);
  consolidated(result);
  input.schema.hideUncertain = false;
  const shown = buildEvidenceReport(input);
  assert.match(shown.markdown, /\| \[p1\]\(#item-p1\) \| 0 \| 971 \(uncertain\) \|/);
  assert.equal(shown.uncertainty[0].hidden, false);
});

test('nested value and undeclared field remain auditable and all generated links resolve', () => {
  const result = buildEvidenceReport(fixture());
  assert.deepEqual(result.items[0].fields.find(f => f.canonical === 'Route').value, nested);
  const route = result.markdown.match(/^- Route: (.+)$/m)[1];
  assert.deepEqual(JSON.parse(route.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))), nested);
  assert.deepEqual(result.items[0].fields.find(f => f.originalName === 'route'), {
    originalName: 'route', canonical: null, value: 'retain me', status: 'unmarked', hidden: true,
  });
  assert.match(result.markdown, /\[p2\]\(#item-p2\): undeclared-field: route/);
  assert.doesNotMatch(result.markdown, /retain me|\]\(#ghost\)/);
  const known = anchors(result.markdown);
  assert.equal(new Set(known).size, result.items.length);
  const refs = links(result.markdown);
  assert.deepEqual(refs.slice(0, 4).map(([, anchor]) => anchor), known);
  assert.equal(refs.length, result.items.length + result.normalization.length + result.uncertainty.length);
  for (const [id, anchor] of refs) {
    assert.equal(anchor, `item-${id}`);
    assert.ok(known.includes(anchor));
  }
  consolidated(result);
});

test('ambiguous aliases, duplicate IDs, and undeclared markers fail rather than losing evidence', () => {
  const schema = fixture();
  schema.schema.fields[1].aliases.push('步数');
  assert.throws(() => buildEvidenceReport(schema), /ambiguous field spelling/);
  const row = fixture();
  row.items[0].fields.push(field('Moves', 10));
  assert.throws(() => buildEvidenceReport(row), /same name/);
  const ids = fixture();
  ids.items[0].id = ids.items[1].id;
  assert.throws(() => buildEvidenceReport(ids), /duplicate item ID/);
  const marker = fixture();
  marker.items[1].fields[0].uncertaintyMarker = '?';
  assert.throws(() => buildEvidenceReport(marker), /undeclared uncertainty marker/);
});

test('documented v0.2.0 replay import forwards the same export', () => {
  assert.deepEqual(Object.keys(legacy), ['buildEvidenceReport']);
  assert.equal(legacy.buildEvidenceReport, buildEvidenceReport);
});
