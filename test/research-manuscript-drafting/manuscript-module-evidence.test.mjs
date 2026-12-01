import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-manuscript-drafting/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-manuscript-plan.mjs', skill));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;

// Retained fixture pins, not recalculated from the current Markdown or plan.
const pins = {
  idea: 'd097cf2252dac90c863be91a10fcf1e9f11ee851d5c9523b4259b7d4f37dd918',
  notebook: '38ce2e8cd2f4cc88cf4848384f4be16e77a95a662a2f05e9843f45d21146f7dd',
  plan: '3b30fb442d6a68e514abee677e3d4a8d001f4476d5e2fdcc228549bc01b8a2c8',
};
const normalizeCode = { start: 173, end: 245, sha256: '4c097dd0bebbf9e265f11fc9123960676770f4ea06adafd176e298f627c167ed' };
const tallyCode = { start: 344, end: 396, sha256: '0ae5e110c3d5af81b77229a334364b964d19d1d133435388bc4e9c3e03b3e24b' };
const exportGap = { owner: 'export-owner', reason: 'Unimplemented: no export code exists in the notebook snapshot.' };
const plan = {
  kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 200, claimFileSha256: pins.idea, sourceFileSha256: pins.notebook,
  sections: [
    { id: 'methods', title: 'Methods', words: 120, claims: [{
      id: 'normalize', anchor: { start: 31, end: 74, sha256: 'b79b25706b1df3bb2c3480178ebf5acd7e7929759ca956b0aed7342583c07e17' },
      evidence: [normalizeCode], open: null,
    }] },
    { id: 'results', title: 'Results', words: 80, claims: [{
      id: 'tally', anchor: { start: 75, end: 110, sha256: '3a85efe6e33aa37a5d193f169ba6c758cc3b4556e067cc89fa4ee856896d9fde' },
      evidence: [tallyCode], open: null,
    }, {
      id: 'export', anchor: { start: 111, end: 145, sha256: '17f1d14a2bc71798bc055ab849ac6f8362854c30328eff311e5790ced2973459' },
      evidence: [], open: exportGap,
    }] },
  ],
  displays: [
    { id: 'figure-normalize', sectionId: 'methods', source: normalizeCode, owner: 'methods-owner' },
    { id: 'table-tally', sectionId: 'results', source: tallyCode, owner: 'results-owner' },
  ],
};
const decision = { planSha256: pins.plan, reviewerId: 'fixture-layout-reviewer', decision: 'approved' };
const openItems = [{ sectionId: 'results', claimId: 'export', ...exportGap }];
const gapFindings = ['missing-evidence', 'open-claim-item'].map(code => ({ code, sectionId: 'results', claimId: 'export' }));

function pinnedText(bytes, { start, end, sha256 }) {
  const slice = bytes.subarray(start, end);
  assert.equal(sha(slice), sha256);
  return slice.toString('utf8');
}

test('three planned modules reconcile to two notebook cells and one owned gap', async t => {
  const doc = (await readFile(new URL('assets/manuscript-module-evidence.md', skill), 'utf8')).replace(/\r\n/g, '\n');
  function block(language) {
    const blocks = [...doc.matchAll(new RegExp(`\\n\`\`\`${language}\\n([^]*?)\\n\`\`\``, 'g'))];
    assert.equal(blocks.length, 1, `expected one ${language} snapshot`);
    return Buffer.from(`${blocks[0][1]}\n`, 'utf8');
  }
  const idea = block('text');
  const notebook = block('json');
  assert.equal(sha(idea), pins.idea);
  assert.equal(sha(notebook), pins.notebook);
  assert.equal(sha(json(plan)), pins.plan);

  const claims = plan.sections.flatMap(section => section.claims);
  assert.deepEqual(claims.map(claim => [claim.id, pinnedText(idea, claim.anchor)]), [
    ['normalize', 'Normalize trims whitespace from toy tokens.'],
    ['tally', 'Tally counts the normalized tokens.'],
    ['export', 'Export writes the tally to a file.'],
  ]);
  // Parse only the JSON data; no import, evaluation, or notebook kernel.
  const snapshot = JSON.parse(notebook);
  assert.equal(snapshot.nbformat, 4);
  assert.deepEqual(snapshot.cells.map(cell => cell.id), ['normalize', 'tally']);
  for (const [i, cell] of snapshot.cells.entries()) {
    assert.equal(cell.cell_type, 'code');
    assert.equal(cell.execution_count, null);
    assert.deepEqual(cell.outputs, []);
    assert.equal(cell.id, claims[i].id);
    assert.equal(pinnedText(notebook, claims[i].evidence[0]), JSON.stringify(cell.source));
  }

  const dir = await mkdtemp(join(tmpdir(), 'aio-module-evidence-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = ['plan.json', 'idea.txt', 'modules.ipynb', 'review.json'].map(name => join(dir, name));
  await writeFile(files[1], idea);
  await writeFile(files[3], json({ kind: 'manuscript-plan-review', schemaVersion: 1, decisions: [decision] }));
  async function replay(candidate = plan, source = notebook) {
    await Promise.all([writeFile(files[0], json(candidate)), writeFile(files[2], source)]);
    const { stdout, stderr, status, error } = spawnSync(process.execPath, [checker, ...files], { encoding: 'utf8', timeout: 10000 });
    assert.ifError(error);
    assert.equal(status, 1, stderr || stdout);
    assert.equal(stderr, '');
    const report = JSON.parse(stdout);
    assert.equal(report.status, 'not-ready');
    assert.deepEqual(report.openItems, openItems);
    return report;
  }

  await t.test('declared layout approval preserves both placements without implementing export', async () => {
    const report = await replay();
    assert.equal(report.planSha256, pins.plan);
    assert.equal(report.claimFileSha256, pins.idea);
    assert.equal(report.sourceFileSha256, pins.notebook);
    assert.deepEqual(report.sections, plan.sections);
    assert.deepEqual(report.sections[1].claims[1].evidence, []);
    assert.deepEqual(report.displays, plan.displays);
    assert.deepEqual(report.approval, decision);
    assert.deepEqual(report.findings, gapFindings);
  });

  await t.test('byte-only notebook drift leaves the layout declaration current but invalidates evidence', async () => {
    const changed = Buffer.concat([notebook, Buffer.from('\n')]);
    const report = await replay(plan, changed);
    assert.equal(report.sourceFileSha256, sha(changed));
    assert.notEqual(report.sourceFileSha256, pins.notebook);
    assert.deepEqual(report.approval, decision);
    assert.deepEqual(report.displays, plan.displays);
    assert.deepEqual(report.findings, [
      { code: 'source-file-changed' },
      { code: 'evidence-anchor-not-current', sectionId: 'methods', claimId: 'normalize', span: normalizeCode },
      { code: 'evidence-anchor-not-current', sectionId: 'results', claimId: 'tally', span: tallyCode },
      ...gapFindings,
      { code: 'display-source-not-current', displayId: 'figure-normalize' },
      { code: 'display-source-not-current', displayId: 'table-tally' },
    ]);
  });

  await t.test('moving either display requires a fresh declaration even with identical notebook bytes', async () => {
    for (const [index, sectionId] of ['results', 'methods'].entries()) {
      const moved = structuredClone(plan);
      moved.displays[index].sectionId = sectionId;
      const report = await replay(moved);
      assert.equal(report.sourceFileSha256, pins.notebook);
      assert.notEqual(report.planSha256, pins.plan);
      assert.deepEqual(report.displays, moved.displays);
      assert.equal(report.approval, null);
      assert.deepEqual(report.findings, [
        ...gapFindings, { code: 'approval-revision-mismatch' }, { code: 'current-approval-required' },
      ]);
    }
  });
});
