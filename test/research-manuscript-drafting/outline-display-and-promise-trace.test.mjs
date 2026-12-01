import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-outline-display-and-promise-trace.mjs', import.meta.url));
const baseChecker = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
function span(bytes, text) {
  const slice = Buffer.from(text);
  const start = bytes.indexOf(slice);
  assert.ok(start >= 0);
  return { start, end: start + slice.length, sha256: sha(slice) };
}

const comparative = [
  ['comparison', 'Explain which bins were compared.', 'Compare red bins with blue bins.', 'We compared red and blue bins using the same tile-count rule.', 'batch: red=5 blue=3', null],
  ['estimate', 'Report the estimated count difference.', 'Report the two-tile count difference.', 'The red bin had two more tiles.', 'difference: 2 tiles', 'Δn'],
];
const followThrough = [
  ['negative-case', 'Show the negative case.', 'A green-bin pair ties at four tiles.', 'The green bins tied.', 'green pair: 4 versus 4', null],
  ['replicability', 'Describe how to reproduce the tally.', 'Count one tile per ledger row.', 'Count each ledger row once by bin label.', 'procedure: tally one tile per row', null],
];

function fixture(seeds = comparative) {
  const opening = seeds.map(row => row[1]).join(' ');
  const disputed = 'All later bin pairs differ.';
  const obsolete = 'old table: difference=8 (withdrawn)';
  const claims = Buffer.from(`Résumé of the toy ledger\n${opening}\n${seeds.map(row => row[2]).join('\n')}\n${disputed}\n`);
  const source = Buffer.from(`Toy ledger édition\n${seeds.map(row => row[4]).join('\n')}\n${obsolete}\n`);
  const artifacts = seeds.map(([id, , , , held]) => ({ id: `${id}-output`, status: 'current', span: span(source, held) }));
  artifacts.push({ id: 'obsolete-table', status: 'obsolete', span: span(source, obsolete) });
  const plan = {
    kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 300, claimFileSha256: sha(claims), sourceFileSha256: sha(source),
    sections: seeds.map(([id, , claim], i) => ({ id, title: `About ${id}`, words: [120, 150][i], claims: [
      { id: `${id}-claim`, anchor: span(claims, claim), evidence: [artifacts[i].span], open: null },
    ] })),
    displays: seeds.map(([id], i) => ({ id: `${id}-display`, sectionId: id, source: artifacts[i].span, owner: 'layout-owner' })),
  };
  const trace = {
    kind: 'outline-display-and-promise-trace', schemaVersion: 1, manuscriptPlanSha256: sha(json(plan)), artifacts,
    displayBindings: plan.displays.map(({ id }, i) => ({ displayId: id, artifactId: artifacts[i].id })),
    opening: span(claims, opening),
    promises: seeds.map(([id, prompt, , answer, , notation], i) => ({
      id: `${id}-promise`, openingSpan: span(claims, prompt), sectionId: id, owner: `${id}-owner`, artifactId: artifacts[i].id,
      answer, notation,
    })),
  };
  return { claims, source, plan, trace, disputed };
}

function invoke(args, status) {
  const child = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 15000, shell: false });
  assert.ifError(child.error);
  assert.equal(child.status, status, child.stderr || child.stdout);
  if (status === 2) {
    assert.equal(child.stdout, '');
    return child.stderr;
  }
  assert.equal(child.stderr, '');
  return JSON.parse(child.stdout);
}

async function run(t, data, status, { assembled, reviewedTraceSha256, compareBase, traceBytes, preservePlanPin, reviewDigest } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'aio-outline-trace-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const planBytes = json(data.plan);
  traceBytes ??= json(preservePlanPin ? data.trace : { ...data.trace, manuscriptPlanSha256: sha(planBytes) });
  const review = json({ kind: 'manuscript-plan-review', schemaVersion: 1, decisions: [
    { planSha256: reviewDigest ?? sha(planBytes), reviewerId: 'synthetic-assessor', decision: 'approved' },
  ] });
  const [tracePath, ...basePaths] = await Promise.all([
    ['trace.json', traceBytes], ['plan.json', planBytes], ['claims.txt', data.claims], ['source.txt', data.source], ['review.json', review],
  ].map(async ([name, bytes]) => {
    const path = join(dir, name);
    await writeFile(path, bytes);
    return path;
  }));
  if (compareBase !== undefined) invoke([baseChecker, ...basePaths], compareBase);
  const args = [checker, tracePath, ...basePaths];
  if (assembled !== undefined) {
    const path = join(dir, 'assembled.txt');
    await writeFile(path, assembled);
    args.push(path, reviewedTraceSha256 ?? sha(traceBytes));
  }
  const result = invoke(args, status);
  if (status !== 2) {
    assert.equal(result.traceSha256, sha(traceBytes));
    assert.equal(result.assembledSha256, assembled === undefined ? null : sha(assembled));
    assert.equal(result.status, status === 1 ? 'not-ready' : assembled === undefined ? 'outline-ready' : 'assembly-trace-matched');
  }
  return result;
}

const codes = result => result.findings.map(row => row.code);

// Each source acceptance uses its own fresh fixture; consolidated acceptance is exercised separately.
test('outline maps two current empirical outputs and rejects an obsolete table even when the bytes match', async t => {
  const data = fixture();
  const current = await run(t, data, 0);
  assert.deepEqual(current.displays.map(row => [row.id, row.sectionId, row.artifactId, row.source]),
    data.plan.displays.map((row, i) => [row.id, row.sectionId, data.trace.artifacts[i].id, data.trace.artifacts[i].span]));
  assert.equal(current.sourceFileSha256, sha(data.source));
  const old = data.trace.artifacts[2];
  data.plan.displays[1].source = old.span;
  data.trace.displayBindings[1].artifactId = old.id;
  const blocked = await run(t, data, 1, { compareBase: 0 });
  assert.deepEqual(blocked.findings, [{ code: 'display-artifact-obsolete', displayId: 'estimate-display',
    sectionId: 'estimate', artifactId: old.id, owner: 'layout-owner' }]);
  assert.deepEqual(blocked.displays[1].artifact, old);
  data.trace.displayBindings[1].artifactId = 'estimate-output';
  assert.deepEqual(codes(await run(t, data, 1, { compareBase: 0 })), ['display-artifact-pin-mismatch']);
});

test('comparison and estimate are planned in different sections; assembly flags an unanswered promise and notation change', async t => {
  const data = fixture();
  const planned = await run(t, data, 0);
  assert.deepEqual(planned.promises.map(row => [row.id, row.sectionId, row.answer, row.notation]), comparative.map(
    ([id, , , answer, , notation]) => [`${id}-promise`, id, answer, notation]));
  const [compare, estimate] = data.trace.promises;
  const assembled = `## comparison\n${compare.answer}\n\n## estimate\n${estimate.answer} \`${estimate.notation}\`\n`;
  await run(t, data, 0, { assembled, reviewedTraceSha256: planned.traceSha256 });
  const changed = `## comparison\nBoth bins were counted.\n\n## estimate\n${compare.answer}\n${estimate.answer} \`Δm\`\n`;
  const blocked = await run(t, data, 1, { assembled: changed, reviewedTraceSha256: planned.traceSha256 });
  assert.deepEqual(blocked.findings, [
    { code: 'promise-unanswered', promiseId: 'comparison-promise', sectionId: 'comparison' },
    { code: 'promise-notation-drift', promiseId: 'estimate-promise', sectionId: 'estimate', expectedNotation: 'Δn' },
  ]);
  const absent = assembled.replace(' `Δn`', '');
  assert.deepEqual(codes(await run(t, data, 1, { assembled: absent })), ['promise-notation-drift']);
});

test('opening traces negative case and replicability to sections, owners and held artifacts', async t => {
  const data = fixture(followThrough);
  const ready = await run(t, data, 0);
  assert.deepEqual(ready.promises, data.trace.promises.map((row, i) => ({ ...row, artifact: data.trace.artifacts[i] })));
  const scenarios = [
    ['missing owner', 0, data => { data.trace.promises[0].owner = null; }, 'promise-owner-missing'],
    ['missing artifact', 1, data => { data.trace.promises[1].artifactId = null; }, 'promise-support-not-current'],
    ['missing planned section', 1, data => { data.trace.promises[1].sectionId = 'unplanned'; }, 'promise-section-missing'],
    ['obsolete supporting bytes', 0, data => { data.trace.promises[0].artifactId = 'obsolete-table'; }, 'promise-support-not-current'],
    ['unsupported artifact digest even when source revision matches', 1, data => {
      data.trace.artifacts.unshift({ id: 'wrong-pin', status: 'current', span: span(data.source, 'Toy ledger édition') });
      data.trace.artifacts[0].span.sha256 = '0'.repeat(64);
      data.trace.promises[1].artifactId = 'wrong-pin';
    }, 'promise-support-not-current'],
    ['wrong opening locator', 1, data => {
      data.trace.promises[1].openingSpan = span(data.claims, 'Count one tile per ledger row.');
    }, 'opening-promise-not-current'],
  ];
  for (const [name, index, mutate, code] of scenarios) await t.test(name, async t => {
    const blocked = fixture(followThrough);
    mutate(blocked);
    const report = await run(t, blocked, 1, { compareBase: 0 });
    const affected = blocked.trace.promises[index];
    assert.deepEqual(report.findings.filter(row => row.promiseId), [{ code, promiseId: affected.id,
      sectionId: affected.sectionId, owner: affected.owner, artifactId: affected.artifactId }]);
    assert.equal(report.promises.length, 2);
  });
});

function withDispute(data) {
  const claim = { id: 'later-pairs', anchor: span(data.claims, data.disputed), evidence: [],
    open: { owner: 'review-owner', reason: 'No later pairs observed; claim disputed.' } };
  data.plan.sections[1].claims.push(claim);
  return claim;
}

test('two placed displays for three seeded claims do not clear the unsupported claim or its owner', async t => {
  const data = fixture();
  const claim = withDispute(data);
  const blocked = await run(t, data, 1);
  assert.equal(blocked.sections.flatMap(row => row.claims).length, 3);
  assert.deepEqual(blocked.sections[1].claims[1], claim);
  assert.deepEqual(blocked.displays.map(({ id, sectionId, source, owner }) => ({ id, sectionId, source, owner })), data.plan.displays);
  assert.ok(blocked.allocatedWords <= blocked.wordBudget);
  assert.equal(blocked.approval.decision, 'approved');
  assert.deepEqual(codes(blocked), ['missing-evidence', 'open-claim-item']);
  assert.deepEqual(blocked.openItems, [{ sectionId: 'estimate', claimId: claim.id, ...claim.open }]);
});

test('fitting budget keeps a disputed claim and proposed exhibit visible as distinct blockers', async t => {
  const data = fixture();
  const claim = withDispute(data);
  const proposed = { id: 'later-pairs-exhibit', sectionId: 'estimate', source: null, owner: 'exhibit-owner' };
  data.plan.displays.push(proposed);
  data.trace.displayBindings.push({ displayId: proposed.id, artifactId: null });
  const blocked = await run(t, data, 1);
  assert.equal(blocked.allocatedWords, 270);
  assert.equal(blocked.wordBudget, 300);
  assert.equal(blocked.approval.decision, 'approved');
  assert.deepEqual(codes(blocked), ['missing-evidence', 'open-claim-item', 'display-proposed']);
  assert.deepEqual(blocked.openItems, [{ sectionId: 'estimate', claimId: claim.id, ...claim.open }]);
  assert.deepEqual(blocked.displays.at(-1), { ...proposed, artifactId: null, artifact: null });
});

test('assembly requires the original trace bytes and keeps base review checks in force', async t => {
  const data = fixture();
  const planned = await run(t, data, 0);
  data.trace.promises[1].notation = 'Δm';
  assert.match(await run(t, data, 2, { assembled: '', reviewedTraceSha256: planned.traceSha256 }), /Reviewed trace digest/);
  assert.deepEqual(codes(await run(t, data, 1, { reviewDigest: '0'.repeat(64) })),
    ['approval-revision-mismatch', 'current-approval-required']);
  data.plan.sections[1].words++;
  assert.match(await run(t, data, 2, { preservePlanPin: true }), /Manuscript plan revision/);
});

test('rejects ambiguous input and does not normalize literal answer text', async t => {
  const data = fixture();
  const duplicate = json(data.trace).toString().replace('"schemaVersion": 1', '"schemaVersion": 2, "schemaVersi\\u006fn": 1');
  assert.match(await run(t, data, 2, { traceBytes: duplicate }), /Duplicate JSON object key/);
  assert.match(await run(t, data, 2, { assembled: '## comparison\n## comparison\n' }), /repeated assembled section/);
  assert.match(await run(t, data, 2, { assembled: Buffer.alloc(256 * 1024 + 1) }), /256 KiB/);
  assert.match(await run(t, data, 2, { assembled: Buffer.from([0xff]) }), /UTF-8/i);
  const [compare, estimate] = data.trace.promises;
  assert.match(await run(t, data, 2, { assembled: `## comparison\n\`\`\`\n${compare.answer}\n\`\`\`\n` }), /without fenced blocks/);
  const estimateSection = `\n## estimate\n${estimate.answer} \`Δn\`\n`;
  const assembled = `## comparison\n${compare.answer}\n${compare.answer}\n${estimateSection}`;
  assert.deepEqual(codes(await run(t, data, 1, { assembled })), ['promise-answer-ambiguous']);
  const changedWhitespace = `## comparison\n${compare.answer} \n${estimateSection}`;
  assert.deepEqual(codes(await run(t, data, 1, { assembled: changedWhitespace })), ['promise-unanswered']);
});
