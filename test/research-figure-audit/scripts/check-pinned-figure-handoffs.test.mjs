import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkComponentVersions, checkInsertion, checkPageLineage, estimateLogAxis, repairLabels, sha256,
} from '../../../skills/research-figure-audit/scripts/check-pinned-figure-handoffs.mjs';

const pin = (text) => {
  const bytes = Buffer.from(text);
  return { bytes, sha256: sha256(bytes) };
};
const json = (record) => pin(JSON.stringify(record));
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

test('three extracted image identities resolve to exact deck pages; source edit stales intermediary', () => {
  const pages = [
    { id: 'cover' },
    { id: 'sorting', image: svg('<rect width="3" height="3"/>') },
    { id: 'text' },
    { id: 'review', image: svg('<circle cx="5" cy="5" r="3"/>') },
    { id: 'filing', image: svg('<path d="M0 0L6 6"/>') },
  ];
  const source = json(pages);
  const extracts = [1, 3, 4].map((index) => pin(pages[index].image));
  const mappings = [
    { page: 2, slideId: 'sorting', imageSha256: extracts[0].sha256 },
    { page: 4, slideId: 'review', imageSha256: extracts[1].sha256 },
    { page: 5, slideId: 'filing', imageSha256: extracts[2].sha256 },
  ];
  const intermediary = json({ sourceSha256: source.sha256, pages: mappings });
  assert.deepEqual(checkPageLineage(source, intermediary, extracts), {
    status: 'mapped', sourceSha256: source.sha256, intermediarySha256: intermediary.sha256, mappings,
  });
  const edited = json([{ id: 'cover', title: 'Updated cover' }, ...pages.slice(1)]);
  assert.deepEqual(checkPageLineage(edited, intermediary, extracts), { status: 'stale-intermediary' });
  assert.throws(() => checkPageLineage(source, intermediary, extracts.toReversed()), /image does not match/);
  const wrongPage = json({ sourceSha256: source.sha256, pages: [{ ...mappings[0], page: 1 }, ...mappings.slice(1)] });
  assert.throws(() => checkPageLineage(source, wrongPage, extracts), /invalid page locator/);
});

test('repair a mapped unit at its block and do not guess at an ambiguous block', () => {
  const figure = json([{ id: 'axis-unit', text: 'm�' }, { id: 'legend-unit', text: 'm�' }]);
  const map = json({ figureSha256: figure.sha256, entries: [
    { id: 'axis-unit', before: 'm�', after: 'm²' },
    { id: 'legend-unit', before: 'm�', after: 'm²' },
    { id: 'legend-unit', before: 'm�', after: 'm³' },
  ] });
  const receipt = repairLabels(figure, map);
  assert.equal(receipt.mapSha256, map.sha256);
  assert.deepEqual(receipt.repaired, [{ id: 'axis-unit', text: 'm²' }, { id: 'legend-unit', text: 'm�' }]);
  assert.deepEqual(receipt.log, [
    { id: 'axis-unit', before: 'm�', after: 'm²', status: 'corrected' },
    { id: 'legend-unit', before: 'm�', status: 'open', reason: 'ambiguous' },
  ]);
  assert.throws(() => repairLabels(json([{ id: 'axis-unit', text: 'cm�' }]), map), /stale label map/);
});

test('log-axis recovery checks visible estimates and never fills an obscured mark', () => {
  const plot = pin(svg('<path d="M10 20V220"/><text x="0" y="20">100</text><text x="0" y="220">1</text>' +
    '<circle id="a" cx="20" cy="120" r="3"/><circle id="b" cx="40" cy="150" r="3"/>' +
    '<circle id="c" cx="60" cy="85" r="3"/><rect x="50" y="75" width="20" height="20" fill="white"/>'));
  const axis = [{ pixel: 220, value: 1 }, { pixel: 20, value: 100 }];
  const specimen = plot.bytes.toString('utf8');
  const visiblePixel = (id) => Number(specimen.match(new RegExp(`<circle id="${id}" cx="\\d+" cy="(\\d+)"`))[1]);
  const readings = { exportSha256: plot.sha256, axis, marks: [
    { id: 'a', pixel: visiblePixel('a'), status: 'visible' },
    { id: 'b', pixel: visiblePixel('b'), status: 'visible' },
    { id: 'c', status: 'obscured' },
  ] };
  const tolerance = 0.02;
  const results = estimateLogAxis(plot, readings);
  assert.deepEqual(results.map(({ id, kind, status, exportSha256 }) => [id, kind, status, exportSha256]), [
    ['a', 'plot-estimate', 'estimated', plot.sha256], ['b', 'plot-estimate', 'estimated', plot.sha256],
    ['c', 'plot-estimate', 'obscured', plot.sha256],
  ]);
  assert.ok(Math.abs(results[0].value - 10) <= tolerance);
  assert.ok(Math.abs(results[1].value - 5) <= tolerance);
  assert.equal(results[2].value, null);
  assert.throws(() => estimateLogAxis(pin(svg('<text>new</text>')), readings), /stale mark readings/);
  assert.throws(() => estimateLogAxis(plot, { ...readings, axis: [{ pixel: 220, value: 0 }, axis[1]] }), /invalid log calibration/);
});

test('compare symbol versions across figures without altering or interpreting rights rows', () => {
  const figures = ['v2', 'v1'].map((version, i) => {
    const id = `figure-${i + 1}`;
    const exportRef = pin(svg(`<use href="#badge-${version}"/>`));
    const sourceSha256 = pin(svg(`<symbol id="badge-${version}"/>`)).sha256;
    const binding = { figureSha256: exportRef.sha256, releaseRevision: 'fictional-release', origin: 'adapted', sourceRevision: version, sourceSha256 };
    const rights = { ...binding, decision: 'cleared', reviewerId: 'fictional', evidenceRef: `${id}-fixture`, creditLine: 'Fictional credit' };
    return { id, exportRef, componentRef: json({ figureSha256: exportRef.sha256, components: [{ id: 'badge', version }] }), rights };
  });
  const before = figures.map(({ rights }) => structuredClone(rights));
  const requirements = json({ badge: 'v2' });
  assert.deepEqual(checkComponentVersions(requirements, figures), {
    requirementsSha256: requirements.sha256,
    findings: [{ figure: 'figure-2', figureSha256: figures[1].exportRef.sha256, component: 'badge', version: 'v1', expected: 'v2' }],
  });
  assert.deepEqual(figures.map(({ rights }) => rights), before);
  assert.throws(() => checkComponentVersions(requirements, [{ ...figures[0], componentRef: figures[1].componentRef }]), /stale component inventory/);
});

test('bind both variants and exact label and caption to this draft; block stale drafts and rejected references', () => {
  const before = pin('Intro\n@figure-slot(flow)\nBody');
  const selectedText = 'Intro\n@figure(compact) [fig-flow] Filing steps\nBody';
  const after = pin(selectedText);
  const variants = ['compact', 'wide'].map((id, i) => ({ id, exportRef: pin(svg(`<rect width="${i + 1}" height="2"/>`)) }));
  const candidates = variants.map(({ id, exportRef }, i) => ({ id, exportSha256: exportRef.sha256, disposition: i === 0 ? 'selected' : 'rejected' }));
  const plan = { beforeSha256: before.sha256, afterSha256: after.sha256, slot: 'flow', label: 'fig-flow', caption: 'Filing steps', candidates };
  const handoff = json(plan);
  const check = (inputs) => checkInsertion({ before, after, handoff, variants, ...inputs });
  assert.deepEqual(check(), { handoffSha256: handoff.sha256, candidates, blockers: [] });
  assert.deepEqual(check({ before: pin('New intro\n@figure-slot(flow)\nBody') }).blockers, ['stale-draft']);
  const checkRevised = (text) => {
    const revised = pin(text);
    return check({ after: revised, handoff: json({ ...plan, afterSha256: revised.sha256 }) });
  };
  assert.deepEqual(checkRevised(`${selectedText} still mentions @figure(wide).`).blockers, ['rejected-variant-reference']);
  for (const text of [selectedText.replace('Filing steps', 'Generic steps'), selectedText.replace('fig-flow', 'fig-other'),
    `Intro\nBody\n@figure(compact) [fig-flow] Filing steps`]) {
    assert.deepEqual(checkRevised(text).blockers, ['placement-label-or-caption']);
  }
});
