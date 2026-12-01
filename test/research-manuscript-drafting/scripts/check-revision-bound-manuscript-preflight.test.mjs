import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assembleSections, digest, reviewMethods, reviewVenueEdit, templatePreflight } from '../../../skills/research-manuscript-drafting/scripts/check-revision-bound-manuscript-preflight.mjs';

const h3 = id => ({ id, text: `### Tray ${id}\nComparison: Paper tiles fit better than felt tiles [@paper] [@felt].\nLimitation: Only one tray was counted [@paper].\n` });
const rule = section => ({ id: section.id, sha256: digest(section.text), allowedCitations: ['paper', 'felt'] });
const change = (section, before, after) => ({ ...section, text: section.text.replace(before, after) });
const codes = result => result.findings.map(({ id, code }) => [id, code]);
const a = h3('H3-a');
const b = h3('H3-b');
const c = h3('H3-c');
const d = h3('H3-d');
const extra = h3('H3-extra');

test('F-49510e1fea1b59c2 / 46cbb14b: stale class and figure findings clear at static preflight only', () => {
  const profile = { className: 'lantern-proceedings', figurePaths: ['figures/trays.pdf'] };
  const old = '\\documentclass{old-class}\n\\includegraphics{figures/stale.pdf}\n';
  const fixed = '\\documentclass{lantern-proceedings}\n\\includegraphics{figures/trays.pdf}\n';
  assert.deepEqual(templatePreflight(old, profile).findings, [
    { code: 'missing-figure', path: 'figures/stale.pdf', line: 2 },
    { code: 'stale-class', path: 'old-class', line: 1 },
  ]);
  assert.deepEqual(templatePreflight(fixed, profile), {
    sourceSha256: digest(fixed), findings: [], check: 'static-only', build: 'not-observed',
  });
});

test('F-49510e1fea1b59c2 / 184914c2: exact section bytes, outline order, and final-output exclusions', () => {
  const initial = { ...a, text: a.text + 'Internal table: | Private count |\nTransition: Unselected bridge.\n' };
  const next = { ...b, text: b.text + 'Transition: Selected bridge.\n' };
  const outline = [rule(initial), { ...rule(next), includeTransition: true }];
  const stale = assembleSections(outline, [next, { ...initial, text: initial.text + '\n' }]);
  assert.deepEqual(codes(stale), [[a.id, 'stale-section']]);
  assert.equal(stale.draft, null);
  assert.deepEqual(assembleSections(outline, [next, initial]), {
    findings: [],
    draft: `${a.text.replace(/^(?:Comparison|Limitation): /gm, '')}\n${b.text.replace(/^(?:Comparison|Limitation): /gm, '')}Selected bridge.\n`,
  });
  const offOutline = assembleSections(outline, [initial, extra]);
  assert.deepEqual(codes(offOutline), [[extra.id, 'unapproved-section'], [next.id, 'missing-section']]);
  assert.equal(offOutline.draft, null);
  const residue = { ...next, text: next.text + 'TODO\n' };
  assert.deepEqual(codes(assembleSections([rule(residue)], [residue])), [[next.id, 'template-residue']]);
});

test('F-49510e1fea1b59c2 / 60ef0ebc: four approved IDs, one missing, one extra and one scoped citation error', () => {
  const wrong = { ...b, text: b.text + 'An unrelated note [@outside].\n' };
  const result = assembleSections([a, wrong, c, d].map(rule), [a, wrong, c, extra]);
  assert.deepEqual(result, { draft: null, findings: [
    { id: extra.id, code: 'unapproved-section', owner: 'assembly' },
    { id: b.id, code: 'citation-outside-scope', owner: 'evidence', line: 4, key: 'outside' },
    { id: d.id, code: 'missing-section', owner: 'assembly' },
  ] });
  const sparse = change(a, ' [@felt]', '');
  const dirty = { ...c, text: c.text + '{{insert voice here}}\n' };
  const consolidated = assembleSections([rule(a), rule(dirty), rule(d)], [sparse, dirty, extra]);
  assert.deepEqual(codes(consolidated), [
    [extra.id, 'unapproved-section'], [a.id, 'stale-section'], [a.id, 'evidence-gap'],
    [c.id, 'template-residue'], [d.id, 'missing-section'],
  ]);
  assert.equal(consolidated.draft, null);
});

test('F-49510e1fea1b59c2 / 88167d45: different H3 owners and either byte change reopens the gate', () => {
  const unsupported = change(a, ' [@felt]', '');
  const boilerplate = { ...b, text: b.text + '{{insert bridge}}\n' };
  const outline = [unsupported, boilerplate].map(rule);
  assert.deepEqual(assembleSections(outline, [boilerplate, unsupported]), { draft: null, findings: [
    { id: a.id, code: 'evidence-gap', owner: 'evidence', line: 2, role: 'Comparison' },
    { id: b.id, code: 'template-residue', owner: 'editing', line: 4 },
  ] });
  for (const [changed, supplied] of [[a.id, [a, boilerplate]], [b.id, [unsupported, b]]]) {
    const result = assembleSections(outline, supplied);
    assert.deepEqual(result.findings.filter(f => f.code === 'stale-section').map(f => f.id), [changed]);
    assert.equal(result.draft, null);
  }
  const correct = [a, b].map(rule);
  assert.ok(assembleSections(correct, [a, b]).draft);
  assert.deepEqual(codes(assembleSections(correct, [a, extra])), [[extra.id, 'unapproved-section'], [b.id, 'missing-section']]);
});

test('F-deb1c1ff44e5a3b1 / c52799c8: withhold sparse H3 and emit only the grounded fixture', () => {
  const sparse = change(a, ' [@felt]', ' [@paper]');
  const blocked = assembleSections([rule(sparse)], [sparse]);
  assert.deepEqual(blocked, { draft: null, findings: [
    { id: a.id, code: 'evidence-gap', owner: 'evidence', line: 2, role: 'Comparison' },
  ] });
  const held = { paper: { tray: 'sample-1', tilesFitting: 7 }, felt: { tray: 'sample-1', tilesFitting: 4 } };
  const trayCount = new Set(Object.values(held).map(row => row.tray)).size;
  const comparison = `The tray fit ${held.paper.tilesFitting} paper tiles [@paper] versus ${held.felt.tilesFitting} felt tiles [@felt].`;
  const limitation = `The count covered ${trayCount} tray [@paper].`;
  const grounded = { id: a.id, text: `### Tray H3-a\nComparison: ${comparison}\nLimitation: ${limitation}\n` };
  const ready = assembleSections([rule(grounded)], [grounded]);
  assert.deepEqual(ready, { findings: [], draft:
    '### Tray H3-a\nThe tray fit 7 paper tiles [@paper] versus 4 felt tiles [@felt].\nThe count covered 1 tray [@paper].\n' });
  const dirty = { ...b, text: b.text + 'TBD\n' };
  const consolidated = assembleSections([rule(a), rule(dirty), rule(c)], [sparse, dirty, extra]);
  assert.deepEqual(codes(consolidated), [[extra.id, 'unapproved-section'], [a.id, 'stale-section'],
    [a.id, 'evidence-gap'], [b.id, 'template-residue'], [c.id, 'missing-section']]);
  assert.equal(consolidated.draft, null);
});

test('F-deb1c1ff44e5a3b1 / e14cb994: reviewed label cannot clear stale pins, residue, or evidence gaps', () => {
  const boilerplate = { ...a, status: 'reviewed', text: a.text.replace(/\nComparison: .*\n/, '\nComparison: {{write comparison}}\n') };
  const stale = assembleSections([rule(a)], [boilerplate]);
  const freshButDirty = assembleSections([rule(boilerplate)], [boilerplate]);
  assert.deepEqual(codes(stale), [[a.id, 'stale-section'], [a.id, 'template-residue'], [a.id, 'evidence-gap']]);
  assert.deepEqual(freshButDirty, { draft: null, findings: [
    { id: a.id, code: 'template-residue', owner: 'editing', line: 2 },
    { id: a.id, code: 'evidence-gap', owner: 'evidence', line: 2, role: 'Comparison' },
  ] });
  assert.equal(stale.draft, null);
  const clean = change(a, 'fit better', 'sat flatter');
  const outline = [rule(clean), rule(b)];
  assert.deepEqual(codes(assembleSections(outline, [clean, extra])), [[extra.id, 'unapproved-section'], [b.id, 'missing-section']]);
  const current = assembleSections(outline, [clean, b]);
  assert.deepEqual(current.findings, []);
  assert.match(current.draft, /sat flatter/);
});

test('F-deb1c1ff44e5a3b1 / 0a1a9d81: concise edit passes, two claim changes are located and revision-bound', () => {
  const fillerPrefix = 'It is worth noting that ';
  const subgroupClause = 'among wide trays only';
  const source = `${fillerPrefix}we timed the test.\n felt lining was associated with fewer slips.\nThe pattern was observed ${subgroupClause}.\n`;
  const concise = source.slice(fillerPrefix.length);
  const candidate = concise.replace('was associated with', 'caused').replace(` ${subgroupClause}`, '');
  const brief = { sourceSha256: digest(source), fillerPrefix, subgroupClause };
  const accepted = { code: 'filler-deletion', sourceLine: 1, candidateLine: 1 };
  assert.deepEqual(reviewVenueEdit(source, concise, brief), {
    sourceSha256: digest(source), candidateSha256: digest(concise), accepted: [accepted], findings: [],
  });
  assert.deepEqual(reviewVenueEdit(source, candidate, brief), {
    sourceSha256: digest(source), candidateSha256: digest(candidate), accepted: [accepted], findings: [
      { code: 'association-to-cause', sourceLine: 2, candidateLine: 2 },
      { code: 'dropped-subgroup-limit', sourceLine: 3, candidateLine: 3 },
    ],
  });
  assert.deepEqual(reviewVenueEdit(concise, candidate, brief).findings, [{ code: 'stale-venue-brief' }]);
});

test('F-deb1c1ff44e5a3b1 / fe5af5f0: only executed searches enter Methods; omission and deviation cite records', () => {
  const planText = JSON.stringify({ databases: ['Paper Lantern Index', 'Felt Tray Register', 'Cardboard Catalog'] });
  const searches = [
    { database: 'Felt Tray Register', status: 'not-run', date: null },
    { database: 'Paper Lantern Index', status: 'executed', date: '2031-03-04' },
    { database: 'Cardboard Catalog', status: 'executed', date: '2031-03-07' },
  ];
  const eligibilityChanges = [{ date: '2031-03-08', before: 'Paper tiles only', after: 'Paper and felt tiles' }];
  const ledgerText = JSON.stringify({ searches, eligibilityChanges });
  const pins = { planSha256: digest(planText), ledgerSha256: digest(ledgerText) };
  assert.deepEqual(reviewMethods(planText, ledgerText, pins), {
    ...pins,
    performed: [
      { ...searches[1], planRecord: '/databases/0', record: '/searches/1' },
      { ...searches[2], planRecord: '/databases/2', record: '/searches/2' },
    ],
    omissions: [{ database: searches[0].database, status: 'not-run', planRecord: '/databases/1', record: '/searches/0' }],
    deviations: [{ ...eligibilityChanges[0], record: '/eligibilityChanges/0' }],
    searchProse: 'We searched Paper Lantern Index on 2031-03-04. We searched Cardboard Catalog on 2031-03-07.',
  });
  assert.throws(() => reviewMethods(planText, ledgerText + '\n', pins), /stale methods inputs/);
  const missing = JSON.stringify({ searches: searches.slice(1), eligibilityChanges });
  const unrecorded = reviewMethods(planText, missing, { ...pins, ledgerSha256: digest(missing) });
  assert.deepEqual(unrecorded.omissions, [{ database: searches[0].database,
    status: 'unrecorded', planRecord: '/databases/1', record: null }]);
  assert.doesNotMatch(unrecorded.searchProse, /Felt Tray Register/);
});
