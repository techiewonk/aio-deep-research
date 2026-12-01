import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const profile = json({
  schemaVersion: 1, venue: 'Fictional Lantern Index', edition: '2031.1',
  identifyingArchive: { host: 'drafts.copper-quill.invalid', group: 'Copper Quill Group' },
  required: ['blind-review', 'citation-keys', 'portal-title', 'rendered-pdf-review'],
});
// A fixed synthetic key-map receipt, not a claim that any bibliography was verified.
const bibliography = json({
  schemaVersion: 1, inputSha256: sha('fictional source record'), bibtexSha256: sha('fictional bibliography export'),
  status: 'round-trip-preserved', keyMap: [{ citationKey: 'FieldNote', keptId: 'note-1', sourceIds: ['note-1'] }],
  findings: [], limits: 'Synthetic key map only.',
});
const frozen = (key, host, title) => ({
  'venue.json': profile,
  'manuscript.txt': `Title: Sorting Paper Lanterns\nByline: Anonymous\nSee [@${key}].\n`,
  'supplement.txt': `Review materials\nArchive: https://${host}/materials\n`,
  'mock-portal.json': json({ kind: 'mock-portal-record', title }),
  'bibliography-receipt.json': bibliography,
});
const planted = frozen('FieldNotes', 'drafts.copper-quill.invalid', 'Sorting Glass Lanterns');
const revised = frozen('FieldNote', 'anonymous.invalid', 'Sorting Paper Lanterns');

// Retained independently of verification; never computed from the evidence being checked.
const commonPins = {
  'venue.json': '7c4d68b87774e08c09e173f394609f6ad7ebfdf061553a9e7b1d106490efa199',
  'bibliography-receipt.json': 'e6f8dfb5cd1c9b112c48baa73313b53500d15f63ba7bbce82b5b02ea257ddb37',
};
const plantedPins = {
  ...commonPins,
  'manuscript.txt': '09d0e5a3a295b288d9af19183ceff46b4bd7e0734e639f192779fec9c098c185',
  'supplement.txt': '70fc0b41f9bb3ac6c37b676c3b9fc0a29fdd42fa0e80d7b33078109541ada487',
  'mock-portal.json': 'c95bfe3d1cc3e2d5fbbfe061f8722be5dc1124eba91670dd50ade01db9260369',
};
const revisedPins = {
  ...commonPins,
  'manuscript.txt': '510eb150888705e77af1dbc790dd6d1dfff982297119c48f96860cddfb1e178b',
  'supplement.txt': 'a47f3ea79fad3033e698f46a225b843bfd9c4647638729be3179df02be5f32be',
  'mock-portal.json': 'eb2a725b863a1d0bf2a0addc0ac369ef42bf3b295881077909c10f76a4eeab8b',
};

function checkPins(records, pins) {
  assert.deepEqual(Object.keys(records).sort(), Object.keys(pins).sort());
  for (const [name, pin] of Object.entries(pins)) {
    if (sha(records[name]) !== pin) throw new Error(`Exact-byte pin mismatch: ${name}`);
  }
}

function runChecker(script, args, input) {
  const path = fileURLToPath(new URL(`../../skills/${script}`, import.meta.url));
  const result = spawnSync(process.execPath, [path, ...args], { input, encoding: 'utf8', timeout: 5000 });
  if (result.error) throw result.error;
  assert.equal(result.stderr, '');
  return { exit: result.status, report: JSON.parse(result.stdout) };
}

// Only the fixed text-fixture grammar is interpreted. Never follow the archive URL.
function review(t, records, pins) {
  checkPins(records, pins);
  const dir = mkdtempSync(join(tmpdir(), 'aio-venue-gates-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (name, text) => {
    const path = join(dir, name);
    writeFileSync(path, text, { flag: 'wx' });
    return path;
  };
  const venue = JSON.parse(records['venue.json']);
  const portal = JSON.parse(records['mock-portal.json']);
  const manuscript = records['manuscript.txt'].split('\n');
  const supplement = records['supplement.txt'].split('\n');
  const findings = [];
  for (const [line, text] of supplement.entries()) {
    const archive = /^Archive: https:\/\/([a-z0-9.-]+)\/materials$/.exec(text);
    if (archive?.[1] === venue.identifyingArchive.host) {
      findings.push({ id: 'blind-review', locator: `supplement.txt:${line + 1}`,
        against: 'venue.json#/identifyingArchive', host: archive[1], group: venue.identifyingArchive.group });
    }
  }
  const uses = manuscript.flatMap((text, line) => Array.from(text.matchAll(/\[@([A-Za-z][A-Za-z0-9_-]*)\]/g),
    ([, key]) => ({ key, line: line + 1 })));
  assert.ok(uses.length, 'Fixture must exercise citation extraction');
  const usage = json({ schemaVersion: 1, citationKeys: uses.map(({ key }) => key) });
  const citations = runChecker('research-bibliography-management/scripts/citation-key-preflight.mjs', [
    'manifest', write('usage.json', usage), sha(usage), write('bibliography-receipt.json', records['bibliography-receipt.json']),
    pins['bibliography-receipt.json'],
  ]);
  assert.equal(citations.exit, citations.report.missing.length ? 1 : 0);
  for (const { citationKey, positions } of citations.report.missing) {
    for (const position of positions) {
      findings.push({ id: 'citation-keys', locator: `manuscript.txt:${uses[position - 1].line}`,
        against: 'bibliography-receipt.json#/keyMap', citationKey });
    }
  }
  const titleLine = manuscript.findIndex(text => text.startsWith('Title: '));
  assert.notEqual(titleLine, -1);
  const title = manuscript[titleLine].slice('Title: '.length);
  if (title !== portal.title) {
    findings.push({ id: 'portal-title', locator: 'mock-portal.json#/title', against: `manuscript.txt:${titleLine + 1}`,
      expected: title, observed: portal.title });
  }

  const candidate = json({ schemaVersion: 1, kind: 'submission-figure-manifest', figures: [],
    files: ['manuscript.txt', 'supplement.txt'].map(name => ({ name, sha256: pins[name] })) });
  const binding = { candidateSha256: sha(candidate), checklistSha256: pins['venue.json'] };
  const observed = [
    ['blind-review', pins['supplement.txt']],
    ['citation-keys', citations.report],
    ['portal-title', pins['mock-portal.json']],
  ];
  const receipts = observed.map(([id, input]) => {
    const rows = findings.filter(row => row.id === id);
    return { id, ...binding, result: rows.length ? 'failed' : 'passed', evidenceSha256: sha(json({ input, rows })) };
  });
  // A PDF review is required but no PDF was rendered or examined; lack of a receipt is not a failed inspection.
  const checked = runChecker('research-submission-packaging/scripts/check-submission-receipts.mjs', [
    write('candidate.json', candidate), write('venue.json', records['venue.json']),
  ], json({ schemaVersion: 1, kind: 'submission-review-worklist', ...binding, required: venue.required, receipts, figureReviews: [] }));
  assert.equal(checked.report.candidateSha256, binding.candidateSha256);
  assert.equal(checked.report.checklistSha256, binding.checklistSha256);
  const notChecked = checked.report.checks.flatMap(({ id, status }, i) => status === 'missing'
    ? [{ id, locator: `venue.json#/required/${i}`, reason: 'No rendered PDF available for review' }] : []);
  return { exit: checked.exit, status: checked.report.status, findings, notChecked,
    checks: Object.fromEntries(checked.report.checks.map(({ id, status }) => [id, status])) };
}

test('independently detects three planted failures but keeps the unrun review separate; refuses readiness', t => {
  const result = review(t, planted, plantedPins);
  assert.equal(result.exit, 1);
  assert.equal(result.status, 'not-ready');
  assert.deepEqual(result.checks, {
    'blind-review': 'failed', 'citation-keys': 'failed', 'portal-title': 'failed', 'rendered-pdf-review': 'missing',
  });
  assert.deepEqual(result.findings, [
    { id: 'blind-review', locator: 'supplement.txt:2', against: 'venue.json#/identifyingArchive',
      host: 'drafts.copper-quill.invalid', group: 'Copper Quill Group' },
    { id: 'citation-keys', locator: 'manuscript.txt:3', against: 'bibliography-receipt.json#/keyMap', citationKey: 'FieldNotes' },
    { id: 'portal-title', locator: 'mock-portal.json#/title', against: 'manuscript.txt:1',
      expected: 'Sorting Paper Lanterns', observed: 'Sorting Glass Lanterns' },
  ]);
  assert.deepEqual(result.notChecked, [{ id: 'rendered-pdf-review', locator: 'venue.json#/required/3',
    reason: 'No rendered PDF available for review' }]);
});

test('separately pinned repairs clear only observed failures, not the required unrun review', t => {
  const result = review(t, revised, revisedPins);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.checks, {
    'blind-review': 'recorded-pass', 'citation-keys': 'recorded-pass', 'portal-title': 'recorded-pass', 'rendered-pdf-review': 'missing',
  });
  assert.equal(result.notChecked[0].id, 'rendered-pdf-review');
  assert.equal(result.status, 'not-ready');
  assert.equal(result.exit, 1);
});

test('byte drift in any input cannot be accepted with the retained pins', () => {
  for (const name of Object.keys(plantedPins)) {
    assert.throws(() => checkPins({ ...planted, [name]: `${planted[name]}\n` }, plantedPins),
      { message: `Exact-byte pin mismatch: ${name}` });
  }
});
