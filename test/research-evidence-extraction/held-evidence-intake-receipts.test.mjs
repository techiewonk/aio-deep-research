import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { archivalHandoff } from '../../skills/research-evidence-extraction/scripts/check-partial-held-evidence-handoffs.mjs';
import { datedLedger } from '../../skills/research-evidence-extraction/scripts/check-scoped-evidence-and-locator-receipts.mjs';
import { heldDocuments } from '../../skills/research-evidence-extraction/scripts/check-held-document-and-reading-receipts.mjs';
import { roleCrosswalk, identityReceipt, exportIntake, paperIntake }
  from '../../skills/research-evidence-extraction/scripts/check-held-evidence-intake-receipts.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = (sourceId, version, text) => ({ sourceId, version, text, sha256: hash(text) });
const line = (source, n) => ({ line: n, quote: source.text.split('\n')[n - 1] });

test('compare archival windows of two fictional jurisdictions without treating gaps as absences', () => {
  const findingAid = pin('rota-finding-aid', 'r2', [
    'Box R-4: undated later copy; custody: Index Desk then Reading Room.',
    'Paper inventory first lists this paper in 1921.',
    'Reading Room transfer recorded in 1923.',
    'Cedar Jurisdiction, 1921: rota sheet.',
    'Cedar Jurisdiction, 1923: rota sheet.',
    'Maple Jurisdiction, 1922: rota sheet.',
  ].join('\n'));
  const diplomatic = pin('rota-diplomatic', 'd1', 'Place the ledgere on the tray.');
  const modernized = pin('rota-modernized', 'm2', 'Place the ledger on the tray.');
  const r = archivalHandoff({ findingAid,
    copy: { handle: 'R-4', custody: ['Index Desk', 'Reading Room'], writtenDate: null, dateBounds: [1921, 1923],
      locator: line(findingAid, 1), dateEvidence: [
        { bound: 'not-before', year: 1921, ...line(findingAid, 2) },
        { bound: 'not-after', year: 1923, ...line(findingAid, 3) },
      ] },
    diplomatic: { source: diplomatic, ...line(diplomatic, 1) },
    modernized: { source: modernized, ...line(modernized, 1), editorialChange: 'ledgere → ledger' },
    term: { value: 'ledger', generatorRevision: 'r1' }, label: { value: 'rota desk', firstAttested: 1921 },
    periods: [
      { label: 'Cedar Jurisdiction', years: [1921, 1923], entries: [{ year: 1921, ...line(findingAid, 4) }, { year: 1923, ...line(findingAid, 5) }] },
      { label: 'Maple Jurisdiction', years: [1921, 1923], entries: [{ year: 1922, ...line(findingAid, 6) }] },
    ],
  });
  assert.deepEqual(r.copy.custody, ['Index Desk', 'Reading Room']);
  assert.equal(r.copy.writtenDate, null);
  assert.deepEqual(r.copy.dateBounds, [1921, 1923]);
  assert.deepEqual(r.copy.dateEvidence.map(e => e.locator.line), [2, 3]);
  assert.deepEqual([r.editions.diplomatic, r.editions.modernized].map(e => [e.sourceId, e.version, e.line, e.sha256]),
    [[diplomatic.sourceId, 'd1', 1, diplomatic.sha256], [modernized.sourceId, 'm2', 1, modernized.sha256]]);
  assert.deepEqual(r.comparison.map(c => [c.period, c.years, c.coverage.map(y => y.status)]), [
    ['Cedar Jurisdiction', [1921, 1923], ['held', 'uncovered', 'held']],
    ['Maple Jurisdiction', [1921, 1923], ['uncovered', 'held', 'uncovered']],
  ]);
  for (const c of r.comparison) {
    assert.equal(c.comparisonBasis, 'surviving-records-only');
    assert.ok(c.coverage.filter(y => y.status === 'uncovered').every(y => y.negativeEvidence === false));
  }
});

test('point-in-time receipt selects only the applicable held revision', () => {
  const jurisdiction = 'Cedar Jurisdiction';
  const provisions = [
    { jurisdiction, revision: 'enacted-r1', locator: 'reading-room-rule §2 p.1', effectiveFrom: '2031-01-01', effectiveUntil: '2031-04-01' },
    { jurisdiction, revision: 'amended-r2', locator: 'reading-room-amendment §2 p.3', effectiveFrom: '2031-04-01', effectiveUntil: '2032-01-01' },
  ];
  const at = asOf => datedLedger({ asOf, jurisdiction, provisions, opinions: [], dockets: [] });
  assert.deepEqual(at('2031-03-31').effectiveProvision, provisions[0]);
  assert.deepEqual(at('2031-04-01').effectiveProvision, provisions[1]);
  assert.equal(at('2030-12-31').effectiveProvision, null);
  assert.equal(at('2032-01-01').effectiveProvision, null);
  assert.equal(at('2031-04-01').applicability, 'withheld');
});

test('role tiers retain pinned conflicting wording for review only', () => {
  const records = [['guideline', 'use a blue divider'], ['annotation', 'use a yellow divider'], ['label', 'use a blue divider']]
    .map(([role, value], i) => {
      const source = pin(`folder-${role}`, `r${i + 1}`, `divider: ${value}`);
      return { id: role, role, field: 'divider', value, source, at: line(source, 1) };
    });
  const r = roleCrosswalk(records);
  for (const { role, value, source } of records) {
    assert.deepEqual(r.tiers[role], [{ id: role, field: 'divider', value,
      at: { sourceId: source.sourceId, version: source.version, sha256: source.sha256, ...line(source, 1) } }]);
  }
  assert.deepEqual(r.conflicts, [{ field: 'divider', assertionIds: ['guideline', 'annotation', 'label'], state: 'research-review' }]);
  assert.equal(r.recommendation, null);
  assert.throws(() => roleCrosswalk([{ ...records[0], value: 'use a gray divider' }]), /Unmatched field/);
});

test('normalize toy catalog synonyms without resolving ambiguity or promoting withdrawn and derived rows', () => {
  const catalog = { sourceId: 'folder-catalog', release: 'r5', rows: [
    { id: 'folder-a', aliases: ['cedar folder', 'cedar file', 'starter'] },
    { id: 'folder-b', aliases: ['maple folder', 'maple file', 'starter'] },
  ] };
  const subject = 'folder-a', other = 'folder-b';
  const label = pin('folder-pair-label', 'r1', 'Old label listed a shared shelf slot.');
  const annotation = pin('folder-pair-note', 'r3', 'Index note derived from the old shelf listing.');
  const evidence = [
    { id: 'old-label', subject, other, kind: 'label', state: 'withdrawn', source: label, at: line(label, 1) },
    { id: 'derived-note', subject, other, kind: 'annotation', state: 'derived', derivedFrom: 'old-label', source: annotation, at: line(annotation, 1) },
  ];
  const r = identityReceipt(catalog, [' Cedar  FILE ', 'MAPLE FILE'], evidence);
  assert.deepEqual(r.matches.map(row => [row.normalized, row.id]), [['cedar file', subject], ['maple file', other]]);
  assert.equal(r.labels[0].state, 'withdrawn');
  assert.equal(r.labels[0].at.sha256, label.sha256);
  assert.equal(r.annotations[0].derivedFrom, 'old-label');
  assert.equal(r.annotations[0].at.version, 'r3');
  assert.equal(r.interaction, 'unknown');
  assert.equal(identityReceipt(catalog, ['cedar file', 'maple file'], []).interaction, 'unknown');
  const ambiguous = identityReceipt(catalog, ['STARTER', 'maple file'], evidence);
  assert.deepEqual(ambiguous.matches[0].candidateIds, [subject, other]);
  assert.equal(ambiguous.matches[0].identity, 'ambiguous');
  assert.equal(ambiguous.interaction, 'unresolved-identity');
  assert.deepEqual(ambiguous.labels, []);
});

const product = 'cedar-folder';
function feed(id, kind, period, data, tail = null) {
  const source = pin(id, 'export-r1', data.map((r) => r.quote).join('\n') || 'No rows in this local receipt.');
  const page = { number: 1, state: tail === 'failed' ? 'failed' : 'held', records: data.map(({ quote, ...row }, i) =>
    ({ ...row, at: line(source, i + 1) })) };
  return { id, kind, product, period, source, state: tail === 'failed' ? 'failed' : tail ? 'partial' : 'complete',
    pages: tail === 'missing' ? [page, { number: 2, state: 'missing', records: [] }] : [page] };
}
const event = (id, revision, dated, quote, fields = {}) => ({ id, revision, dated, quote, ...fields });

test('administrative exports preserve feed types, dates, partial coverage and review holds', () => {
  const spring = ['2031-03-01', '2031-05-31'];
  const summer = ['2031-06-01', '2031-08-31'];
  const inputs = [
    feed('label-feed', 'label', ['2031-01-01', '2031-12-31'], [
      event('lbl-1', 'r1', '2031-01-02', 'Label r1: tan tab.'), event('lbl-2', 'r2', '2031-04-02', 'Label r2: blue tab.'),
    ]),
    feed('notice', 'communication', spring, [event('notice-1', 'r1', '2031-04-03', 'Notice: store folders flat.')]),
    feed('recalls', 'recall', spring, [event('return-1', 'r1', '2031-04-10', 'Desk return: exchange incorrectly sized binders.')]),
    feed('reports', 'spontaneous-report', summer, [
      event('note-a', 'r1', '2031-06-01', 'Desk A: tab intact.', { submitter: 'desk-a', value: 'intact' }),
      event('note-b', 'r1', '2031-06-02', 'Desk B: tab torn.', { submitter: 'desk-b', value: 'torn' }),
    ], 'missing'),
    feed('classes', 'classification', spring, [
      event('class-a', 'r1', '2031-03-01', 'Classification: long-tab.', { value: 'long-tab' }),
      event('class-b', 'r2', '2031-04-01', 'Classification: short-tab.', { value: 'short-tab', supersedes: 'class-a' }),
    ]),
    feed('empty-notices', 'communication', summer, []), feed('failed-notices', 'communication', summer, [], 'failed'),
  ];
  const r = exportIntake(inputs);
  assert.deepEqual(r.exports.map(x => [x.kind, x.period, x.outcome]), inputs.map((x, i) =>
    [x.kind, x.period, ['returned', 'returned', 'returned', 'partial', 'returned', 'empty', 'failed'][i]]));
  assert.deepEqual(r.exports[0].records.map(x => [x.id, x.revision, x.dated]),
    [['lbl-1', 'r1', '2031-01-02'], ['lbl-2', 'r2', '2031-04-02']]);
  assert.deepEqual(r.exports[3].pages.map(x => x.state), ['held', 'missing']);
  assert.deepEqual(r.exports[3].records.map(x => x.submitter), ['desk-a', 'desk-b']);
  for (const [i, receipt] of r.exports.entries()) {
    const { source, pages } = inputs[i];
    assert.deepEqual(receipt.source, { sourceId: source.sourceId, version: source.version, sha256: source.sha256 });
    assert.deepEqual(receipt.records.map(x => x.at), pages.flatMap(p => p.records).map(row => ({ ...receipt.source, ...row.at })));
  }
  assert.deepEqual(r.supersededClassifications, ['class-a']);
  assert.equal(r.exports[4].records[1].supersedes, 'class-a');
  assert.deepEqual(r.discordance, [{ exportId: 'reports', product, recordIds: ['note-a', 'note-b'], state: 'research-review' }]);
  assert.deepEqual([r.consensus, r.diagnosis, r.incidence, r.recommendation], [null, null, null, null]);
  assert.throws(() => exportIntake([{ ...inputs[3], state: 'complete' }]), /Inconsistent export state/);
});

function paper(id, blocks) {
  const bytes = Buffer.from('<article>' + blocks.map(lines => `<section>${lines.map(x => `<p>${x}</p>`).join('')}</section>`).join('') + '</article>');
  const doc = { id, version: 'html-r1', bytes, sha256: hash(bytes), depth: 'full-copy', pages: blocks.map((lines, i) => {
    const text = lines.join('\n');
    return { physical: i + 1, printed: `p${i + 1}`, state: 'read', text, textSha256: hash(text), method: 'held-fixture-text' };
  }) };
  const at = (page, line) => {
    const quote = blocks[page - 1][line - 1];
    return { source: id, page, line, start: 0, end: [...quote].length, quote };
  };
  return { doc, at };
}

test('a two-paper derivative batch retains two section bounds, dropped and conflicting references', () => {
  const a = paper('sorting-paper', [
    ['Overview', 'We counted return slips.', 'Approach', 'We grouped slips by tray.'],
    ['Tray Index | 2020', 'Return Rota | 2021', 'Desk List | 2022'],
  ]);
  const b = paper('filing-paper', [['Folder Count | 2022']]);
  const held = heldDocuments([a.doc, b.doc]);
  const [first, second] = paperIntake(held, [{ id: a.doc.id,
    sections: [{ name: 'Overview', first: a.at(1, 1), last: a.at(1, 2) }, { name: 'Approach', first: a.at(1, 3), last: a.at(1, 4) }],
    inventory: [{ id: 'a1', at: a.at(2, 1) }, { id: 'a2', at: a.at(2, 2) }, { id: 'a3', at: a.at(2, 3) }],
    parsed: [{ id: 'a1', title: ' Tray Index ', year: 2020 }, { id: 'a2', title: 'Return Rota', year: 2023 }],
  }, { id: b.doc.id, sections: [], inventory: [{ id: 'b1', at: b.at(1, 1) }],
    parsed: [{ id: 'b1', title: 'Folder Count', year: 2022 }] }]);
  assert.deepEqual(first.sections.map(s => [s.name, s.first.physical, s.first.line, s.last.line]),
    [['Overview', 1, 1, 2], ['Approach', 1, 3, 4]]);
  const [accepted, conflict] = first.references;
  assert.equal(accepted.state, 'accepted');
  assert.deepEqual(accepted.normalized, { title: 'Tray Index', year: 2020 });
  assert.deepEqual([accepted.at.physical, accepted.at.printed, accepted.at.originalSha256, accepted.at.quote],
    [2, 'p2', a.doc.sha256, 'Tray Index | 2020']);
  assert.deepEqual([conflict.state, conflict.flags, conflict.source.year, conflict.reported.year, conflict.normalized],
    ['unresolved', ['year-conflict'], 2021, 2023, null]);
  const dropped = first.references[2];
  assert.deepEqual([dropped.state, dropped.at.physical, dropped.at.line, dropped.at.quote], ['dropped', 2, 3, 'Desk List | 2022']);
  assert.equal(first.inventoryStatus, 'incomplete');
  assert.equal(first.reviewRequired, true);
  assert.equal(second.references[0].state, 'accepted');
  assert.deepEqual([second.references[0].at.physical, second.references[0].at.printed, second.references[0].at.originalSha256],
    [1, 'p1', b.doc.sha256]);
  assert.equal(second.inventoryStatus, 'covered');
  assert.equal(second.reviewRequired, false);
  assert.throws(() => paperIntake(held, [{ id: a.doc.id, sections: [], inventory: [{ id: 'b1', at: b.at(1, 1) }], parsed: [] }]), /another paper/);
});
