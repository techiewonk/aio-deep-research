import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as canonical from '../../skills/research-submission-packaging/scripts/check-compiled-manuscript-preflight.mjs';
import * as legacy from '../../skills/research-submission-packaging/scripts/check-compiled-manuscript-preflight.mjs';

const { fixture, replay } = canonical;

const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const at = (file, line, column) => ({ file, line, column });
const find = (r, kind, key) => r.findings.find(row => row.kind === kind && row.key === key);
const missingAt = at('shared.tex', 1, 22);
const unusedAt = at('notes.bib', 5, 7);

test('both compiled-manuscript entry points preserve the 0.2.0 exports and exact CLI fixture report', () => {
  assert.deepEqual(Object.keys(canonical), ['fixture', 'replay']);
  assert.deepEqual(legacy, canonical);
  const cwd = fileURLToPath(new URL('../../skills/research-submission-packaging/', import.meta.url));
  for (const name of ['check-compiled-manuscript-preflight.mjs', 'check-compiled-manuscript-preflight.mjs']) {
    const run = spawnSync(process.execPath, [`scripts/${name}`], { cwd });
    assert.ifError(run.error);
    assert.equal(run.status, 0);
    assert.equal(run.stderr.length, 0);
    assert.equal(sha(run.stdout), '41517bb6a1f1f249b034363bbbcd95629c9a980cb2d1e54d07ee8ef22b898552');
  }
});

test('TeX scope deduplicates the same unresolved citation reached by two live paths', () => {
  const r = replay();
  assert.deepEqual(r.texBuildDefects, [{ kind: 'missing', key: 'lostnote', occurrences: [{ at: missingAt, routes: [
    ['main.tex', 'left.tex', 'shared.tex'], ['main.tex', 'right.tex', 'shared.tex'],
  ] }] }]);
  assert.deepEqual(r.inactive, ['stale.tex']);
  assert.ok(Object.hasOwn(r.files, 'stale.tex'));
  assert.deepEqual(r.exclusions, [at('shared.tex', 2, 1), at('main.tex', 5, 1), at('notes.qmd', 4, 1)]);
  assert.equal(r.findings.some(row => /commentonly|staleonly|hidden|absent-appendix-label/.test(row.key)), false);
  assert.deepEqual(find(r, 'unused', 'orphan'), { kind: 'unused', key: 'orphan', at: [unusedAt] });
  assert.match(r.limits, /No build, external metadata verification, claim support, novelty, venue judgment or release decision/);
});

test('held TeX and Quarto reconcile both ways, with separate malformed, near-match, and duplicate provenance', () => {
  const r = replay();
  const before = Object.fromEntries(Object.entries(fixture).map(([name, text]) => [name, sha(text)]));
  assert.deepEqual(r.files, before);
  assert.deepEqual(r, replay());
  assert.deepEqual(Object.fromEntries(Object.entries(fixture).map(([name, text]) => [name, sha(text)])), before);
  assert.deepEqual(r.counts, { citedKeys: 6, malformedKeys: 1, distinctSites: 9, pathOccurrences: 11 });
  assert.deepEqual(r.findings.map(({ kind, key }) => [kind, key]), [
    ['missing', 'lostnote'], ['missing', 'ambers'], ['near-match', 'ambers'], ['malformed', 'bad!key'],
    ['duplicate-bibliography-key', 'slate'], ['unused', 'orphan'],
  ]);
  assert.deepEqual(find(r, 'missing', 'lostnote').occurrences[0].at, missingAt);
  assert.deepEqual(find(r, 'unused', 'orphan').at, [unusedAt]);
  const near = find(r, 'near-match', 'ambers');
  assert.deepEqual(near.occurrences, [{ at: at('notes.qmd', 2, 9), routes: [['review.qmd', 'notes.qmd']] }]);
  assert.deepEqual(near.suggestions, [{ key: 'amber', at: [at('notes.bib', 1, 7)] }]);
  assert.deepEqual(find(r, 'malformed', 'bad!key').occurrences[0].at, at('notes.qmd', 3, 13));
  assert.deepEqual(find(r, 'duplicate-bibliography-key', 'slate').at, [at('notes.bib', 2, 7), at('extra.bib', 1, 7)]);
  assert.equal(r.exact.find(row => row.key === 'slate').status, 'ambiguous');
  assert.deepEqual(r.exact.filter(row => row.status === 'unique').map(row => row.key), ['amber', 'wick', 'atlas']);
  assert.deepEqual(r.exact.find(row => row.key === 'amber').occurrences[0].at, at('shared.tex', 1, 15));
  assert.deepEqual(r.exact.find(row => row.key === 'wick').occurrences[1].at, at('notes.qmd', 1, 11));
});

test('isolated metadata gate fails an absent audit key, a disagreement, and a missing field independently', () => {
  const r = replay();
  assert.equal(r.metadata.status, 'blocked');
  assert.deepEqual(r.metadata.scope.map(row => row.key), ['amber', 'slate', 'wick', 'atlas']);
  assert.deepEqual(r.metadata.findings, [
    { kind: 'metadata-mismatch', key: 'slate', field: 'title', at: at('audit.json', 3, 1),
      independentAt: at('independent.json', 3, 1), recorded: 'Slate List', independent: 'Slate Index' },
    { kind: 'missing-field', key: 'wick', field: 'year', at: at('audit.json', 4, 1), independentAt: at('independent.json', 4, 1) },
    { kind: 'absent-audit-key', key: 'atlas', at: at('metadata.tex', 1, 32), independentAt: at('independent.json', 5, 1) },
  ]);
});

test('exact table values and identification-to-code mismatch stay outside the TeX defect list', () => {
  const r = replay();
  assert.deepEqual(r.valueReview, [{ kind: 'exact-value-mismatch', prose: { at: at('main.tex', 6, 23), value: '0.125' },
    table: { at: at('table.tex', 2, 9), value: '0.152' } }]);
  assert.deepEqual(r.designReview, [{ kind: 'identification-code-mismatch', design: { at: at('design.txt', 1, 12), value: 'site' },
    code: { at: at('model.R', 1, 21), value: 'treatment' } }]);
  assert.deepEqual(r.texBuildDefects.map(row => row.kind), ['missing']);
  assert.equal(r.mayChangeResults, false);
});

const json = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;
const engine = 'index-tex-1.0';
const bibliography = 'index-bib-1.0';
const overflow = 'warning: Overfull \\hbox (11.0pt too wide) in table.tex:2';
const citation = 'citation: Undefined citation lostnote at shared.tex:1';

function recordedRound(root, rev, { fixCitation, fixOverflow }) {
  const dir = join(root, rev);
  const input = join(dir, 'inputs');
  mkdirSync(input, { recursive: true });
  const files = [
    ['template', 'main.tex', fixture['main.tex']],
    ...['left.tex', 'right.tex', 'shared.tex', 'table.tex', 'metadata.tex'].map(name => ['section', name,
      name === 'shared.tex' && fixCitation ? fixture[name].replace(', lostnote', '') : fixture[name]]),
    ...['notes.bib', 'extra.bib'].map(name => ['bibliography', name, fixture[name]]),
    ['asset', 'layout.txt', `Fictional layout width: ${fixOverflow ? 'wide' : 'narrow'}\n`],
  ].map(([role, name, bytes]) => {
    writeFileSync(join(input, name), bytes);
    return { role, name, sha256: sha(bytes) };
  });
  const manifest = json('manuscript-build-inputs', { files });
  const requirements = json('manuscript-build-requirements', { venueId: 'fictional-index', engine, bibliography, maxPages: 2 });
  const render = `Synthetic opaque render, round ${rev}.\n`;
  const diagnostics = [...fixCitation ? [] : [citation], ...fixOverflow ? [] : [overflow]];
  const log = ['recorded-manuscript-log v1', `manifest-sha256 ${sha(manifest)}`, `engine ${engine}`,
    `bibliography ${bibliography}`, ...diagnostics, 'exit 0', `output ${sha(render)} 1`, ''].join('\n');
  const review = json('manuscript-build-review', { manifestSha256: sha(manifest), requirementsSha256: sha(requirements),
    logSha256: sha(log), outputSha256: sha(render), warningDecisions: fixOverflow ? [] : [
      { line: fixCitation ? 5 : 6, decision: 'rejected', reason: 'Fictional exercise requires no overfull box.' },
    ] });
  const paths = Object.fromEntries(Object.entries({ manifest, requirements, log, render, review }).map(([name, bytes]) => {
    const path = join(dir, `${name}.record`);
    writeFileSync(path, bytes);
    return [name, path];
  }));
  return { input, paths, manifest, requirements, log, render, review, files, pin: sha(review) };
}

function build(round, status, overrides = {}) {
  const paths = { ...round.paths, ...overrides };
  const result = spawnSync(process.execPath, [checker, round.input, paths.manifest, paths.requirements,
    paths.log, paths.render, paths.review, round.pin], { encoding: 'utf8', timeout: 10_000 });
  assert.equal(result.status, status, result.error?.message ?? `${result.stderr}\n${result.stdout}`);
  return JSON.parse(result.stdout);
}
const codes = r => r.blockers.map(({ code }) => code);

test('recorded build rejects both findings, each partial correction, and substituted evidence; only refreshed clean records pass the build check', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-bundle-d241-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const held = recordedRound(dir, 'held', { fixCitation: false, fixOverflow: false });
  const first = build(held, 1);
  assert.deepEqual(codes(first), ['unresolved-citation', 'rejected-warning']);
  assert.deepEqual(first.diagnostics.map(({ line, kind, message }) => ({ line, kind, message })), [
    { line: 5, kind: 'citation', message: 'Undefined citation lostnote at shared.tex:1' },
    { line: 6, kind: 'warning', message: 'Overfull \\hbox (11.0pt too wide) in table.tex:2' },
  ]);
  assert.equal(first.manifestSha256, sha(held.manifest));
  assert.equal(first.logSha256, sha(held.log));
  assert.equal(first.output.sha256, sha(held.render));
  assert.equal(first.reviewSha256, held.pin);
  const citationFixed = recordedRound(dir, 'citation-fixed', { fixCitation: true, fixOverflow: false });
  assert.deepEqual(codes(build(citationFixed, 1)), ['rejected-warning']);
  const layoutFixed = recordedRound(dir, 'layout-fixed', { fixCitation: false, fixOverflow: true });
  assert.deepEqual(codes(build(layoutFixed, 1)), ['unresolved-citation']);
  const clean = recordedRound(dir, 'clean', { fixCitation: true, fixOverflow: true });
  assert.notEqual(sha(clean.manifest), first.manifestSha256);
  assert.ok(codes(build(clean, 1, { log: held.paths.log })).includes('stale-build-input-binding'));
  assert.ok(codes(build(clean, 1, { render: held.paths.render })).includes('stale-output'));
  const refreshed = build(clean, 0);
  assert.equal(refreshed.status, 'recorded-build-checks-current');
  assert.equal(refreshed.manifestSha256, sha(clean.manifest));
  assert.equal(refreshed.logSha256, sha(clean.log));
  assert.equal(refreshed.output.sha256, sha(clean.render));
  assert.deepEqual(refreshed.diagnostics, []);
  for (const round of [held, citationFixed, layoutFixed, clean]) {
    for (const [key, path] of Object.entries(round.paths)) assert.equal(readFileSync(path, 'utf8'), round[key]);
    for (const { name, sha256 } of round.files) assert.equal(sha(readFileSync(join(round.input, name))), sha256);
  }
});
