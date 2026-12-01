import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

const components = [
  { id: 'bandeja-a', original: 'La bandeja A contiene tres fichas.', oldRow: 'A: 3 fichas' },
  { id: 'bandeja-b', original: 'La bandeja B contiene cuatro fichas.', oldRow: 'B: 4 fichas',
    revised: 'La bandeja B contiene dos fichas.', newRow: 'B: 2 fichas' },
  { id: 'duracion', original: 'Las fichas resisten diez lavados.' },
];
const source = revised => Buffer.from(`Recuento de exposición\n${components.slice(0, 2)
  .map(c => revised ? c.newRow ?? c.oldRow : c.oldRow).join('\n')}\n`);
const idea = revised => Buffer.from(`Informe de ideas: revisión del inventario\n${components
  .map(c => revised ? c.revised ?? c.original : c.original).join('\n')}\n`);
const open = { owner: 'equipo-ensayos', reason: 'Falta un registro de los diez lavados.' };
const gap = { sectionId: 'alcance', claimId: 'duracion', ...open };

function span(file, text) {
  const bytes = Buffer.from(text);
  const start = file.indexOf(bytes);
  assert.ok(start >= 0 && start === file.lastIndexOf(bytes), `Expected one exact occurrence: ${text}`);
  return { start, end: start + bytes.length, sha256: sha(bytes) };
}

function makePlan(claims, snapshot, revised) {
  const [a, b, c] = components.map(({ id, original, revised: update, oldRow, newRow }) => ({
    id, anchor: span(claims, revised ? update ?? original : original),
    evidence: oldRow ? [span(snapshot, revised ? newRow ?? oldRow : oldRow)] : [],
    open: oldRow ? null : open,
  }));
  return {
    kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 250,
    claimFileSha256: sha(claims), sourceFileSha256: sha(snapshot),
    sections: [
      { id: 'alcance', title: 'Alcance del recuento', words: 100, claims: [a, c] },
      { id: 'recuento', title: 'Recuento de la bandeja B', words: 150, claims: [b] },
    ],
    displays: [
      { id: 'tabla-a', sectionId: 'alcance', source: a.evidence[0], owner: 'equipo-inventario' },
      { id: 'figura-b', sectionId: 'recuento', source: b.evidence[0], owner: 'equipo-inventario' },
    ],
  };
}

const decision = (plan, state = 'approved') => ({ planSha256: sha(plan), reviewerId: 'revision-sintetica', decision: state });
const codes = report => report.findings.map(finding => finding.code);

test('Spanish plan: flag the stale idea, review revised placement, and freeze only the exact approved architecture', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'aio-spanish-plan-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const paths = ['plan.json', 'ideas.txt', 'recuento.txt', 'revision.json'].map(name => join(dir, name));
  const frozen = join(dir, 'arquitectura-revisada.json');
  async function check(plan, claims, snapshot, ...decisions) {
    const bytes = [plan, claims, snapshot];
    if (decisions.length) bytes.push(json({ kind: 'manuscript-plan-review', schemaVersion: 1, decisions }));
    await Promise.all(bytes.map((value, i) => writeFile(paths[i], value)));
    const { status, stdout, stderr, error } = spawnSync(process.execPath, [checker, ...paths.slice(0, bytes.length)],
      { encoding: 'utf8', timeout: 10000 });
    assert.ifError(error);
    assert.equal(status, 1, stderr || stdout); // The seeded evidence gap must always block drafting.
    assert.equal(stderr, '');
    const report = JSON.parse(stdout);
    assert.equal(report.status, 'not-ready');
    assert.deepEqual([report.planSha256, report.claimFileSha256, report.sourceFileSha256], bytes.slice(0, 3).map(sha));
    assert.deepEqual(report.openItems, [gap]);
    return report;
  }

  const expectedGapFindings = ['missing-evidence', 'open-claim-item'].map(code =>
    ({ code, sectionId: gap.sectionId, claimId: gap.claimId }));
  // Fixture-only simulation of the reviewer's archival step, not a drafting handoff.
  async function archiveReviewedArchitecture(report) {
    if (report.approval?.decision !== 'approved' ||
        report.findings.some(finding => !expectedGapFindings.some(expected =>
          finding.code === expected.code && finding.sectionId === expected.sectionId && finding.claimId === expected.claimId))) {
      return false;
    }
    const [plan, claims, snapshot] = await Promise.all(paths.slice(0, 3).map(path => readFile(path)));
    if (sha(plan) !== report.approval.planSha256 || sha(claims) !== report.claimFileSha256 ||
        sha(snapshot) !== report.sourceFileSha256) return false;
    await writeFile(frozen, plan, { flag: 'wx' });
    return true;
  }

  const oldIdeas = idea(false);
  const oldSource = source(false);
  const currentSource = source(true);
  const oldPlan = makePlan(oldIdeas, oldSource, false);
  const oldBytes = json(oldPlan);
  const oldApproval = decision(oldBytes);

  // The whole-file gate invalidates every old source pin. Compare the recorded local
  // component spans separately to identify the changed component, not to reuse approval.
  const stale = await check(oldBytes, oldIdeas, currentSource, oldApproval);
  assert.deepEqual(stale.approval, oldApproval); // This is still the old plan, not an approval of the new source.
  assert.ok(codes(stale).includes('source-file-changed'));
  assert.ok(stale.findings.some(f => f.code === 'display-source-not-current' && f.displayId === 'figura-b'));
  const staleComponents = stale.findings.filter(f => f.code === 'evidence-anchor-not-current' &&
    sha(currentSource.subarray(f.span.start, f.span.end)) !== f.span.sha256).map(f => f.claimId);
  assert.deepEqual(staleComponents, ['bandeja-b']);
  assert.ok(oldIdeas.includes(Buffer.from('La bandeja B contiene cuatro fichas.')));
  assert.equal(await archiveReviewedArchitecture(stale), false);

  const currentIdeas = idea(true);
  const currentPlan = makePlan(currentIdeas, currentSource, true);
  const currentBytes = json(currentPlan);
  const currentApproval = decision(currentBytes);
  const withoutApproval = await check(currentBytes, currentIdeas, currentSource);
  assert.deepEqual(codes(withoutApproval), ['missing-evidence', 'open-claim-item', 'current-approval-required']);
  assert.equal(await archiveReviewedArchitecture(withoutApproval), false);
  for (const [bytes, prior] of [
    [currentBytes, oldApproval],
    [currentBytes.subarray(0, -1), currentApproval], // Same JSON, different bytes.
  ]) {
    const report = await check(bytes, currentIdeas, currentSource, prior);
    assert.equal(report.approval, null);
    assert.deepEqual(codes(report), ['missing-evidence', 'open-claim-item', 'approval-revision-mismatch', 'current-approval-required']);
    assert.equal(await archiveReviewedArchitecture(report), false);
  }
  for (const state of ['pending', 'declined']) {
    const report = await check(currentBytes, currentIdeas, currentSource, decision(currentBytes, state));
    assert.equal(report.approval.decision, state);
    assert.ok(codes(report).includes('current-approval-required'));
    assert.equal(await archiveReviewedArchitecture(report), false);
  }

  const missingDisplay = structuredClone(currentPlan);
  missingDisplay.displays[1].source = null;
  const missingBytes = json(missingDisplay);
  const proposed = await check(missingBytes, currentIdeas, currentSource, decision(missingBytes));
  assert.deepEqual(proposed.displays[1], missingDisplay.displays[1]);
  assert.deepEqual(codes(proposed), ['missing-evidence', 'open-claim-item', 'display-proposed']);
  assert.equal(proposed.findings.at(-1).displayId, 'figura-b');
  assert.equal(await archiveReviewedArchitecture(proposed), false);
  await assert.rejects(readFile(frozen), { code: 'ENOENT' });

  const reviewed = await check(currentBytes, currentIdeas, currentSource, oldApproval, currentApproval);
  assert.deepEqual(reviewed.approval, currentApproval);
  assert.deepEqual(reviewed.sections, currentPlan.sections);
  assert.deepEqual(reviewed.displays, currentPlan.displays);
  assert.deepEqual(reviewed.displays.map(({ id, sectionId }) => [id, sectionId]),
    [['tabla-a', 'alcance'], ['figura-b', 'recuento']]);
  assert.equal(reviewed.sections.flatMap(section => section.claims).length, 3);
  assert.equal(reviewed.allocatedWords, 250);
  assert.deepEqual(reviewed.findings, expectedGapFindings);
  assert.deepEqual(reviewed.sections[0].claims[1].evidence, []);

  await writeFile(paths[2], oldSource); // A source change after checking invalidates the archival step too.
  assert.equal(await archiveReviewedArchitecture(reviewed), false);
  await writeFile(paths[2], currentSource);
  assert.equal(await archiveReviewedArchitecture(reviewed), true);
  assert.deepEqual(await readFile(frozen), currentBytes);
});
