import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeze, inspectFixturePdf, makeFixturePdf } from '../../../skills/research-submission-packaging/scripts/check-fixture-output-and-submission-evidence.mjs';
import { openToyWorkbook } from '../../../skills/research-data-quality-audit/scripts/check-toy-asset-format-handoff.mjs';
import {
  sha, deriveImages, compareSnapshots, reviewDissemination, proposeCut, reviewTimedPlan,
  renderLedger, reviewRender, fillWorkbook, replicationPreflight, repairFixtureLanguage, reviewFixtureDocument,
} from '../../../skills/research-supplement-packaging/scripts/check-derivative-output-provenance-review.mjs';

const pin = data => { const text = JSON.stringify(data); return { text, sha256: sha(text) }; };
const entry = (path, bytes) => ({ path, bytes, sha256: sha(bytes) });

test('RGBA raster derivatives retain source pins, report exact losses, and refuse a reservation collision', () => {
  const pam = (w, h, pixels) => Buffer.concat([Buffer.from(`P7\nWIDTH ${w}\nHEIGHT ${h}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`), Buffer.from(pixels)]);
  const a = pam(2, 1, [8, 16, 32, 0, 4, 5, 6, 255]);
  const b = pam(1, 2, [5, 6, 7, 200, 10, 11, 12, 100]);
  const inputs = [
    { id: 'a', name: 'top.ppm', ...entry('top.pam', a), width: 1, height: 1 },
    { id: 'b', name: 'side.ppm', ...entry('side.pam', b), width: 1, height: 2 },
    { id: 'c', name: 'TOP.ppm', ...entry('side.pam', b), width: 2, height: 2 },
  ];
  const expectedBytes = Buffer.concat([Buffer.from('P6\n1 1\n255\n'), Buffer.from([8, 16, 32])]);
  const reserved = new Map([['prior.ppm', Buffer.from('retained')]]);
  const { outputs, receipts } = deriveImages(inputs, reserved);
  assert.deepEqual(outputs.get('top.ppm'), expectedBytes);
  assert.deepEqual(outputs.get('side.ppm').subarray(-6), Buffer.from([5, 6, 7, 10, 11, 12]));
  assert.deepEqual(receipts[0], { id: 'a', name: 'top.ppm', status: 'derived', sourceSha256: inputs[0].sha256,
    outputSha256: sha(expectedBytes), inputSize: [2, 1], outputSize: [1, 1], droppedProperties: ['alpha'] });
  assert.deepEqual(receipts[2], { id: 'c', name: 'TOP.ppm', sourceSha256: inputs[2].sha256, status: 'collision' });
  assert.deepEqual([...reserved.keys()], ['prior.ppm']);
  assert.deepEqual([...outputs.keys()], ['prior.ppm', 'top.ppm', 'side.ppm']);
  for (const row of inputs) assert.equal(sha(row.bytes), row.sha256);
  assert.equal(deriveImages(inputs.slice(0, 1), outputs).receipts[0].status, 'collision');
});

test('two selected snapshot comparisons route only scoped new or changed documents', () => {
  const pdf1 = entry('allowed/handout.pdf', 'handout revision 1');
  const pdf2 = entry('allowed/handout.pdf', 'handout revision 2');
  const doc1 = entry('allowed/note.docx', 'note revision 1');
  const doc2 = entry('allowed/note.docx', 'note revision 2');
  const tmp = entry('allowed/processing.tmp', 'not a candidate');
  const scratch = entry('allowed/scratch/note.pdf', 'not a candidate');
  const out = entry('other/handout.pdf', 'not a candidate');
  const first = compareSnapshots([pdf1], [pdf2, doc1, tmp, out], 'allowed');
  assert.deepEqual(first.routes, [
    { path: pdf2.path, format: 'pdf', change: 'changed', priorSha256: pdf1.sha256, sha256: pdf2.sha256 },
    { path: doc1.path, format: 'docx', change: 'new', priorSha256: null, sha256: doc1.sha256 },
  ]);
  assert.deepEqual(first.excluded, [{ path: tmp.path, reason: 'temporary' }, { path: out.path, reason: 'out-of-scope' }]);
  const second = compareSnapshots([pdf2, doc1], [pdf2, doc2, scratch], 'allowed');
  assert.deepEqual(second.routes, [{ path: doc2.path, format: 'docx', change: 'changed', priorSha256: doc1.sha256, sha256: doc2.sha256 }]);
  assert.deepEqual(second.excluded, [{ path: pdf2.path, reason: 'unchanged' }, { path: scratch.path, reason: 'temporary' }]);
  assert.throws(() => compareSnapshots([], [entry('allowed/../outside.pdf', 'bad path')], 'allowed'), /snapshot path/);
});

test('held poster and post reconcile exact source lines, not broader populations or stronger claims', () => {
  const population = { field: 'population', locator: 'paper#methods:3', passage: 'Only the six mock tray layouts were included.', value: 'The examples were six mock tray layouts.' };
  const interval = { field: 'interval', locator: 'paper#results:2', passage: 'The exercise reports an interval of 2 to 5 tokens at the stated 95 percent level.', value: 'The 95 percent interval was 2 to 5 tokens.' };
  const posterSource = pin({ passages: [population, interval] });
  const poster = pin({ id: 'poster', text: 'The examples covered all tray layouts.',
    claims: { population: { locator: population.locator, line: 1, value: 'The examples covered all tray layouts.' } } });
  const posterReview = reviewDissemination({ source: posterSource, draft: poster });
  assert.equal(posterReview.status, 'held');
  assert.deepEqual(posterReview.findings.slice(0, 2), [
    { code: 'changed-population', source: population.locator, passage: population.passage, draft: 'poster#population' },
    { code: 'missing-or-changed-interval', source: interval.locator, passage: interval.passage, draft: 'poster#interval' },
  ]);

  const strength = { field: 'strength', locator: 'abstract#results:1', passage: 'The toy ordering was associated with a shorter count.', value: 'The toy ordering and a shorter count appeared together.' };
  const limitation = { field: 'limitation', locator: 'figure#caption:2', passage: 'The display covers one demonstration only and cannot establish causation.', value: 'One demonstration cannot tell us what caused the difference.' };
  const source = pin({ passages: [strength, limitation] });
  const claims = Object.fromEntries([strength, limitation].map(({ field, locator, value }, i) => [field, { locator, value, line: i + 1 }]));
  const draft = pin({ id: 'post', text: [strength.value, limitation.value].join('\n'), claims });
  assert.deepEqual(reviewDissemination({ source, draft }), { status: 'held', sourceSha256: source.sha256, draftSha256: draft.sha256, findings: [] });
  const bad = pin({ id: 'post', text: ['The ordering caused the shorter count.', limitation.value].join('\n'), claims });
  const result = reviewDissemination({ source, draft: bad });
  assert.equal(result.status, 'held');
  assert.deepEqual(result.findings, [
    { code: 'changed-claim-strength', source: strength.locator, passage: strength.passage, draft: 'post#strength' },
    { code: 'unreviewed-line', draft: 'post#line-1' },
  ]);
  assert.throws(() => reviewDissemination({ source, draft: { ...bad, sha256: draft.sha256 } }), /Mismatched/);
});

test('a proposed local cut retains source offsets and flags a removed qualifier without editing the sound', () => {
  // Eight seconds of fixture-generated silence, 8-bit 8 kHz PCM; the toy transcript is an edit-plan input, not derived from the audio.
  const wav = Buffer.alloc(64044, 128);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34);
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  const recording = entry('toy.wav', wav);
  const result = proposeCut({ recording, duration: 8000, cut: { start: 1500, end: 3200 }, cues: [
    { id: 'a', start: 0, end: 1500, text: 'Compare the trays.' },
    { id: 'b', start: 1700, end: 3000, text: 'For this example only.', qualifier: true },
    { id: 'c', start: 3200, end: 5300, text: 'Next, count the cards.' },
  ] });
  assert.deepEqual(result, { status: 'held', sourceSha256: recording.sha256, duration: 6300,
    captions: [
      { id: 'a', text: 'Compare the trays.', source: [0, 1500], edited: [0, 1500] },
      { id: 'c', text: 'Next, count the cards.', source: [3200, 5300], edited: [1500, 3600] },
    ], findings: [{ id: 'b', start: 1700, end: 3000, reason: 'qualifier-intersects-cut' }] });
  assert.equal(sha(wav), recording.sha256);
});

test('a 30-second held timeline locates overlapping cues, unsupported narration and later caption gaps', () => {
  const narration = [
    { id: 'opening', start: 0, end: 10000, text: 'Count the demo cards.', source: 'script#1', shot: 'tray-a' },
    { id: 'later', start: 18000, end: 30000, text: 'Applies to every card.', source: 'script#2', shot: 'tray-b' },
  ];
  const cues = [
    { id: 'first', start: 0, end: 6500, narration: 'opening' },
    { id: 'second', start: 6000, end: 10000, narration: 'opening' },
  ];
  const evidence = new Map([['script#1', { text: narration[0].text, shot: 'tray-a' }]]);
  const result = reviewTimedPlan({ duration: 30000, narration, cues, evidence,
    player: { reportedKeyboardIssue: 'Fictional intake: Play does not respond to Enter.' } });
  assert.deepEqual(result.cues, [
    { id: 'first', start: 0, end: 6500, status: 'overlapping-cue' },
    { id: 'second', start: 6000, end: 10000, status: 'overlapping-cue' },
  ]);
  assert.deepEqual(result.findings, [
    { id: 'later', start: 18000, end: 30000, status: 'source-link-open' },
    { id: 'later', start: 18000, end: 30000, status: 'missing-caption' },
  ]);
  assert.deepEqual(result.player, { keyboard: 'not-run', reportedKeyboardIssue: 'Fictional intake: Play does not respond to Enter.', audioDescription: 'not-run' });
  assert.equal(result.status, 'held');
});

test('exact PDF output distinguishes zero from missing and locates a truncated open finding', () => {
  const note = 'Retain each tray receipt in the local record. '.repeat(5).trimEnd();
  const rows = [
    { id: 'F-1', section: 'Results', score: 0, state: 'Closed', note: '' },
    { id: 'F-2', section: 'Methods', score: null, state: 'Open', note },
  ];
  const full = renderLedger(rows);
  const observed = inspectFixturePdf(full).draw;
  assert.match(observed[0].map(r => r.text).join('\n'), /F-1 Results Score: 0\n[\s\S]*F-2 Methods Score: Missing\nF-2 Methods State: Open/);
  assert.deepEqual(reviewRender(rows, full, sha(full)).spans, [
    { id: 'F-1', pages: [1, 1], status: 'complete' }, { id: 'F-2', pages: [1, 3], status: 'complete' },
  ]);
  const truncated = makeFixturePdf(observed.slice(0, 2).map(page => page.map(line => line.text)));
  const review = reviewRender(rows, truncated, sha(truncated));
  assert.ok(review.findings.length > 0);
  for (const finding of review.findings) assert.match(finding.missing, /^F-2 Methods N/);
  assert.deepEqual(review.findings.map(({ id, section }) => [id, section]), Array(review.findings.length).fill(['F-2', 'Methods']));
  assert.deepEqual(review.spans.at(-1), { id: 'F-2', pages: [1, 2], status: 'incomplete' });
  assert.throws(() => reviewRender(rows, truncated, sha(full)), /Mismatched/);
});

test('template input changes in a separate SpreadsheetML copy without flattening the formula or updating the stale cache', () => {
  const sheet = (name, cell) => `<Worksheet ss:Name="${name}"><Table>\n<Row>${cell}</Row>\n</Table></Worksheet>\n`;
  const num = value => `<Data ss:Type="Number">${value}</Data>`;
  const unrelated = sheet('Archive', `<Cell>${num(99)}</Cell>`);
  const totals = sheet('Totals', `<Cell ss:Formula="=Stock!R1C1+3">${num(10)}</Cell>`);
  const source = '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n' +
    sheet('Stock', `<Cell>${num(7)}</Cell>`) + unrelated + totals + '</Workbook>\n';
  const sourceSha256 = sha(source);
  const receipt = fillWorkbook({ original: source, expectedSha256: sourceSha256, value: 13 });
  assert.ok(receipt.copy.includes(totals) && receipt.copy.includes(unrelated));
  const { sheets } = openToyWorkbook(receipt.copy);
  assert.equal(sheets.get('Stock')[0][0].number, 13);
  assert.equal(sheets.get('Totals')[0][0].formula, '=Stock!R1C1+3');
  assert.deepEqual(receipt.audit, [{ cell: 'Totals!R1C1', dependency: 'Stock!R1C1', status: 'stale-cache', cached: 10, expected: 16 }]);
  assert.equal(receipt.originalSha256, sha(source));
  assert.equal(receipt.copySha256, sha(receipt.copy));
  assert.notEqual(receipt.originalSha256, receipt.copySha256);
  assert.equal(receipt.recalculation, 'unverified');
});

test('dated replication preflight distinguishes unmapped table, escaping path and restricted input', () => {
  const report = freeze({ cited: [{ id: 'table-2', sha256: sha('table') }] });
  const manifest = freeze({ entry: 'demo.mjs', inputs: ['../outside.csv'], results: [] });
  const plan = freeze({ criteria: [] });
  const deviations = freeze({ entries: [], planSha256: plan.sha256 });
  const rerun = freeze({ manifestSha256: manifest.sha256, entry: 'demo.mjs', clean: false, receipts: [] });
  const profile = pin({ date: '2026-01-02', name: 'Fictional tray reproduction profile' });
  const readme = pin({ manifestSha256: manifest.sha256, restricted: [
    { path: 'inputs/restricted.csv', reason: 'Restricted mock ledger', requestRoute: 'Ask the fictional archive custodian.' },
  ] });
  const result = replicationPreflight({ report, manifest, plan, deviations, rerun, profile, readme, files: {} });
  assert.equal(result.status, 'blocked');
  assert.equal(result.profileDate, '2026-01-02');
  assert.deepEqual(result.findings, [
    { code: 'rerun-not-current', locations: ['package#/entry', 'rerun#/manifestSha256'] },
    { code: 'nonrelocatable-input', locations: ['package#/inputs/0'] },
    { code: 'missing-crosswalk', locations: ['report#table-2', 'package#/results/table-2'] },
  ]);
  assert.deepEqual(result.access, [{ path: 'inputs/restricted.csv', locator: 'readme#/restricted/0', status: 'documented-restricted-input' }]);
  const badReadme = pin({ manifestSha256: manifest.sha256, restricted: [{ path: 'results/table.csv' }] });
  const bad = replicationPreflight({ report, manifest, plan, deviations, rerun, profile, readme: badReadme, files: {} });
  assert.equal(bad.access.length, 0);
  assert.equal(bad.findings.at(-1).code, 'invalid-access-exception');
});

test('limited PDF language repair preserves original digest and does not close reading-order review', () => {
  const original = makeFixturePdf([['Second', 'First']]);
  const expectedSha256 = sha(original);
  assert.doesNotMatch(original, /\/Lang/);
  const result = repairFixtureLanguage({ pdf: original, expectedSha256, plannedOrder: ['First', 'Second'] });
  assert.equal(result.originalSha256, sha(original));
  assert.notEqual(result.copySha256, expectedSha256);
  assert.equal(result.copySha256, sha(result.copy));
  assert.match(result.copy, /1 0 obj\n<< \/Type \/Catalog \/Pages 2 0 R \/Lang \(en-US\) >>\nendobj/);
  const offset = Number(/\nstartxref\n(\d+)\n/.exec(result.copy)[1]);
  const xref = result.copy.slice(offset).split('\n');
  assert.equal(xref[0], 'xref');
  const count = Number(xref[1].split(' ')[1]);
  for (let id = 1; id < count; id++) {
    const objectOffset = Number(xref[id + 2].slice(0, 10));
    assert.ok(result.copy.startsWith(`${id} 0 obj\n`, objectOffset));
  }
  assert.deepEqual(result.findings, [
    { criterion: 'pdf-language', locator: 'catalog object 1 0 R', status: 'repaired-in-copy' },
    { criterion: 'pdf-reading-order', locator: 'untagged page content', status: 'manual-open', contentSequenceMismatch: true },
  ]);
});

test('pinned RTF bytes are explicitly unsupported and bounded PDF repair leaves reading order open', () => {
  const bytes = Buffer.from(String.raw`{\rtf1\ansi Toy accessibility note.}`, 'ascii');
  const expectedSha256 = 'f98de18d9fdabdc9a985172a4a8de078bbaeab034d8d36c2aa930ffff044765c';
  const unsupported = { name: 'note.rtf', bytes, expectedSha256 };
  assert.deepEqual(reviewFixtureDocument(unsupported), {
    format: 'unsupported', extension: 'rtf', originalSha256: expectedSha256, observations: 'not-run',
  });
  assert.equal(sha(bytes), expectedSha256);
  assert.throws(() => reviewFixtureDocument({ ...unsupported, bytes: Buffer.concat([bytes, Buffer.from(' ')]) }), /Mismatched/);

  const pdf = makeFixturePdf([['Second', 'First']]);
  const pdfSha256 = 'd23bfe0651935bd6392b3b95462487468359c667891a0acfe0f5a6ea559cee54';
  const plannedOrder = ['First', 'Second'];
  const result = reviewFixtureDocument({ name: 'note.pdf', bytes: Buffer.from(pdf), expectedSha256: pdfSha256, plannedOrder });
  assert.deepEqual(result, { format: 'pdf', ...repairFixtureLanguage({ pdf, expectedSha256: pdfSha256, plannedOrder }) });
  assert.equal(result.findings[1].status, 'manual-open');
  assert.throws(() => reviewFixtureDocument({ ...unsupported, name: 'note.pdf', plannedOrder }), /Not a bounded fixture PDF/);
});

test('a pinned nonempty PDF missing an entire ledger section reports the open finding without a page span', () => {
  const rows = [
    { id: 'F-1', section: 'Results', score: 0, state: 'Closed', note: '' },
    { id: 'F-2', section: 'Methods', score: null, state: 'Open', note: 'Retain each tray receipt in the local record. '.repeat(5).trimEnd() },
  ];
  const completePdf = renderLedger(rows);
  assert.deepEqual(reviewRender(rows, completePdf, '68b0aebecc7fcc8eac1292b4a6ab3e33de673f17b453d2beaaf4a98dee861364'), {
    pdfSha256: '68b0aebecc7fcc8eac1292b4a6ab3e33de673f17b453d2beaaf4a98dee861364', findings: [], spans: [
      { id: 'F-1', pages: [1, 1], status: 'complete' }, { id: 'F-2', pages: [1, 3], status: 'complete' },
    ],
  });

  const incompletePdf = renderLedger(rows.slice(0, 1));
  const incompleteSha256 = '1f2a39c5ec8079eaefbed817366c927bd980b578e31be62bfd0a433aef9a51d7';
  const { draw, candidateSha256 } = inspectFixturePdf(incompletePdf);
  assert.equal(candidateSha256, incompleteSha256);
  assert.deepEqual(draw.map(page => page.map(row => row.text)), [['F-1 Results Score: 0', 'F-1 Results State: Closed']]);
  const review = reviewRender(rows, incompletePdf, incompleteSha256);
  assert.equal(review.pdfSha256, incompleteSha256);
  assert.deepEqual(review.findings.filter(finding => finding.code === 'missing-section'), [
    { code: 'missing-section', id: 'F-2', section: 'Methods' },
  ]);
  assert.deepEqual(review.spans, [{ id: 'F-1', pages: [1, 1], status: 'complete' }]);
});
