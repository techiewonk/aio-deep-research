import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const worksheet = new URL('../../../skills/research-evidence-synthesis/assets/theme-led-survey-worksheet-example.md', import.meta.url);
const claimCoverage = fileURLToPath(new URL('../../../skills/research-claim-audit/scripts/claim-coverage.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const pin = tuple => sha(JSON.stringify(tuple));
const opts = { skip: !process.env.AIO_TEST_TMPDIR && 'Set AIO_TEST_TMPDIR to disposable local scratch to replay the archive' };

function archive(t) {
  const text = readFileSync(worksheet, 'utf8');
  const { journals, years, unavailable, cap, routes, records } = JSON.parse(text.match(/```json\s*([\s\S]*?)```/)[1]);
  const dir = mkdtempSync(join(process.env.AIO_TEST_TMPDIR, 'aio-folding-survey-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const issues = Object.keys(journals).flatMap(journal => years.flatMap(year => [1, 2, 3, 4].map(q => ({
    journal, label: `${year}-Q${q}`, key: `${journal}-${year}-Q${q}`,
  }))));
  for (const { key } of issues) {
    if (key !== unavailable) writeFileSync(join(dir, `${key}.json`), JSON.stringify(records[key] ?? []));
  }
  function readIssue(key) {
    const bytes = readFileSync(join(dir, `${key}.json`));
    return JSON.parse(bytes).map((row, i) => ({ ...row, issue: key, sourceRevision: sha(bytes), locator: `/${i}/passage` }));
  }
  function inspect(key) {
    try {
      return { status: 'read', rows: readIssue(key) };
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      return { status: 'failed', rows: null, error: err.code };
    }
  }
  function search() {
    const attempted = [];
    const available = issues.filter(issue => issue.key !== unavailable);
    const outcomes = new Map(routes.map(({ id, tag, issue }) => {
      if (attempted.length >= cap) return [id, { status: 'unrun', rows: null }];
      attempted.push(id);
      if (issue) return [id, inspect(issue)];
      const rows = available.flatMap(({ key }) => readIssue(key)).filter(row => row.tags.includes(tag));
      return [id, { status: 'complete', rows, searched: available.length }];
    }));
    return { outcomes, attempted };
  }
  return { text, journals, issues, inspect, search, dir };
}

const ids = rows => rows.map(row => row.id).sort();
const cite = row => row.passage.replace(/\.$/, ` [${row.id}].`);
const rejection = 'In all workshops the guide shortened completion time [A].';

test('original: theme cites both observed positions and keeps missing timing distinct', opts, t => {
  const { text, search } = archive(t);
  const { outcomes } = search();
  const matrix = [...new Map(['M', 'C'].flatMap(route => outcomes.get(route).rows).map(row => [row.id, row])).values()];
  assert.deepEqual(Object.fromEntries(matrix.map(row => [row.id, row.stance])), { A: 'supports', B: 'contradicts', C: 'absent' });
  const [a, b, c] = ['A', 'B', 'C'].map(id => matrix.find(row => row.id === id));
  const survey = text.split('## Checked toy survey\n\n')[1].split('\n\n')[0];
  assert.ok(survey.startsWith(`${cite(a).slice(0, -1)}, whereas ${cite(b).replace(/^In /, 'in ').replace('the guide', 'it')}`));
  assert.match(c.passage, /completion time was not measured/);
  assert.match(survey, /storage report \[C\] did not measure completion time, so it neither supports nor contradicts/);
});

test('original: distinct lens queries retain counterevidence without a second reviewer', opts, t => {
  const { text, search } = archive(t);
  const { outcomes } = search();
  assert.match(text, /same reviewer\*\*, not independent reviews or additional sources/);
  assert.deepEqual(ids(outcomes.get('M').rows), ['A', 'B']);
  assert.deepEqual(ids(outcomes.get('C').rows), ['B', 'C']);
  const counter = outcomes.get('C').rows.find(row => row.stance === 'contradicts');
  const synthesis = text.split('## Checked toy survey')[1].split('## Coverage')[0];
  assert.match(synthesis, /whereas in the Birch workshop it lengthened completion time \[B\]/);
  assert.equal(counter.id, 'B');
});

test('original: merge subsection retrieval routes and reject a broadened claim with the same citation', opts, t => {
  const { text, search, dir } = archive(t);
  const { outcomes } = search();
  const merged = new Map();
  for (const route of ['M', 'C']) {
    for (const row of outcomes.get(route).rows) {
      if (!merged.has(row.id)) merged.set(row.id, { row, routes: [] });
      const entry = merged.get(row.id);
      assert.equal(entry.row.sourceRevision, row.sourceRevision);
      assert.equal(entry.row.locator, row.locator);
      entry.routes.push(route);
    }
  }
  assert.deepEqual([...merged].sort().map(([id, entry]) => [id, entry.routes]), [['A', ['M']], ['B', ['M', 'C']], ['C', ['C']]]);
  assert.equal((text.match(/^- B:/gm) ?? []).length, 1);
  assert.match(text, /retain both M and C as its routes/);

  const { row } = merged.get('A');
  const accepted = cite(row);
  assert.ok(text.includes(`“${rejection}”`));
  const claim = { id: 'guide-timing', text: accepted, kind: 'literature' };
  const passage = { id: row.id, kind: 'source-passage', sourceRevision: row.sourceRevision,
    locator: row.locator, access: 'available', contentSha256: sha(row.passage) };
  const revision = sha(accepted);
  // The accepted sentence repeats the exact accessed passage, adding only a citation.
  const work = { kind: 'claim-worklist', schemaVersion: 1, manuscriptRevision: revision, claims: [claim], evidence: [passage], reviews: [{
    claimId: claim.id, evidenceId: passage.id, reviewerId: 'worksheet-reader', judgment: 'supports',
    claimSha256: pin([claim.id, revision, claim.kind, claim.text]),
    evidenceSha256: pin([passage.id, passage.kind, passage.sourceRevision, passage.locator, passage.access, passage.contentSha256]),
  }] };
  function check(input, status) {
    const path = join(dir, 'claims.json');
    writeFileSync(path, JSON.stringify(input));
    const result = spawnSync(process.execPath, [claimCoverage, path], { encoding: 'utf8', timeout: 5000, maxBuffer: 65536 });
    assert.ifError(result.error);
    assert.equal(result.stderr, '');
    assert.equal(result.status, status);
    return JSON.parse(result.stdout).claims[0];
  }
  assert.equal(check(work, 0).status, 'recorded-support');
  const broadened = check({ ...work, manuscriptRevision: sha(rejection), claims: [{ ...claim, text: rejection }] }, 1);
  assert.equal(broadened.status, 'review-needed');
  assert.deepEqual(broadened.reviews.map(({ evidenceId, status }) => [evidenceId, status]), [['A', 'stale']]);
});

test('original: two journals over 2023–24 preserve the unread quarter and trace comparative citations', opts, t => {
  const { text, journals, issues, inspect } = archive(t);
  const surveyed = issues.map(issue => ({ ...issue, ...inspect(issue.key) }));
  const tally = Object.keys(journals).map(journal => {
    const planned = surveyed.filter(row => row.journal === journal);
    const read = planned.filter(row => row.status === 'read');
    return [planned.length, read.length, planned.filter(row => row.status === 'failed').map(row => row.label), ids(read.flatMap(row => row.rows))];
  });
  assert.deepEqual(tally, [[8, 8, [], ['A', 'C']], [8, 7, ['2024-Q3'], ['B']]]);
  assert.deepEqual(surveyed.filter(row => row.status === 'failed').map(row => [row.key, row.rows, row.error]), [['fold-2024-Q3', null, 'ENOENT']]);
  assert.ok(text.includes('| Fold Ledger | 8 | 7 | 2024-Q3 | 1: B |'));
  const bibliography = text.split('## Coverage and toy bibliography')[1].split('## Replay data')[0];
  for (const { journal, label, rows } of surveyed.filter(issue => issue.status === 'read')) {
    for (const row of rows) {
      assert.ok(bibliography.includes(`- ${row.id}: ${journals[journal]}, ${label}, “${row.title},” \`${row.locator}\`.`));
      assert.match(row.sourceRevision, /^[a-f0-9]{64}$/);
    }
  }
  const comparison = text.split('## Checked toy survey\n\n')[1].split('. ')[0];
  assert.deepEqual(Array.from(comparison.matchAll(/\[([A-Z])\]/g), match => match[1]), ['A', 'B']);
});

test('consolidated: at cap exact empty, failed access and a thin theme stay distinct', opts, t => {
  const { text, search } = archive(t);
  const { outcomes, attempted } = search();
  assert.deepEqual(attempted, ['M', 'C', 'E', 'X', 'T']);
  assert.deepEqual(outcomes.get('E'), { status: 'complete', rows: [], searched: 15 });
  assert.deepEqual(outcomes.get('X'), { status: 'failed', rows: null, error: 'ENOENT' });
  assert.equal(outcomes.get('T').status, 'complete');
  assert.deepEqual(ids(outcomes.get('T').rows), ['C']);
  assert.deepEqual(outcomes.get('F'), { status: 'unrun', rows: null });
  assert.match(text, /Only one available record describes storage \[C\]\. This theme is thin, not empty\. At the attempt cap, leave route F unrun and attach it to this theme/);
});
