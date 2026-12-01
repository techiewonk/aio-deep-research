import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const record = (kind, fields) => json({ schemaVersion: 1, kind, ...fields });
const { AIO_TEST_PDFLATEX: compiler, AIO_TEST_RENDER_SCRATCH: scratch } = process.env;
const bundle = new URL('../../skills/', import.meta.url);
const buildChecker = new URL('research-submission-packaging/scripts/check-manuscript-build.mjs', bundle);
const bib = new URL('research-bibliography-management/scripts/', bundle);

// All TeX passed to the compiler is authored here, not supplied as evidence or by callers.
const source = (heading, cites, target) => String.raw`\input{layout.tex}
\begin{document}
\section{${heading}}\label{sec:note}
\input{note.tex}
See Section~\ref{${target}}. Notes: \cite{${cites}}.
\input{entries.tex}
\end{document}
`;
const drafts = Object.freeze({
  base: source('Sample note', 'Keep,Drop', 'sec:note'),
  restyle: source('Sample note: compact heading', 'Keep', 'sec:absent'),
  competing: source('Sample note', 'Keep,Drop,Add', 'sec:note'),
  mergedBroken: source('Sample note: compact heading', 'Keep,Add', 'sec:absent'),
  resolved: source('Sample note: compact heading', 'Keep,Add', 'sec:note'),
});
const inputFiles = [
  ['template', 'layout.tex', '\\documentclass{article}\n'],
  ['asset', 'note.tex', 'A fictional tally is described here.\n'],
  ['bibliography', 'entries.tex', String.raw`\begin{thebibliography}{9}
\bibitem{Keep} A. Example. Made-up kept note, 2024.
\bibitem{Drop} A. Example. Made-up dropped note, 2024.
\bibitem{Add} A. Example. Made-up added note, 2024.
\end{thebibliography}
`],
];
const headsFor = (base, restyle, competing) => ({ base: sha(base), restyle: sha(restyle), competing: sha(competing) });
const frozenHeads = headsFor(drafts.base, drafts.restyle, drafts.competing);
const headPin = sha(json(frozenHeads));
const resolveTo = candidate => ({ headPin, parents: [frozenHeads.restyle, frozenHeads.competing], candidateSha256: sha(candidate) });

// Fixture-only review state machine: pin the observed heads and a separate resolution.
// Return a handoff only after both competing revisions are explicitly acknowledged.
function handoff(heads, retainedHeadPin, proposal = null) {
  if (sha(json(heads)) !== retainedHeadPin) return { blocker: 'head-set-changed' };
  if (!proposal) return { blocker: 'competing-heads' };
  const { resolution, retainedResolutionPin, candidate } = proposal;
  if (sha(json(resolution)) !== retainedResolutionPin || resolution.headPin !== retainedHeadPin ||
      json(resolution.parents) !== json([heads.restyle, heads.competing]) ||
      resolution.candidateSha256 !== sha(candidate) || Object.values(heads).includes(resolution.candidateSha256)) {
    return { blocker: 'resolution-not-bound' };
  }
  return { candidateSha256: resolution.candidateSha256 };
}
const proposalFor = candidate => {
  const resolution = resolveTo(candidate);
  return { candidate, resolution, retainedResolutionPin: sha(json(resolution)) };
};

function run(executable, args, cwd) {
  const result = spawnSync(executable, args, { cwd, shell: false, encoding: 'utf8', timeout: 20_000, maxBuffer: 128 * 1024 });
  assert.ifError(result.error);
  return result;
}
const cli = (url, cwd, ...args) => run(process.execPath, [fileURLToPath(url), ...args], cwd);
function status(result, expected) {
  assert.equal(result.status, expected, result.stdout + result.stderr);
  return result.stdout;
}
const snapshot = dir => Object.fromEntries(readdirSync(dir).sort().map(name => [name, sha(readFileSync(join(dir, name)))]));

test('conflict withholds handoff until a separate pin binds both exact heads and the reviewed candidate', () => {
  const proposal = proposalFor(drafts.resolved);
  assert.equal(new Set(Object.values(frozenHeads)).size, 3);
  assert.deepEqual(handoff(frozenHeads, headPin), { blocker: 'competing-heads' });
  assert.deepEqual(handoff({ ...frozenHeads, competing: sha('moved head') }, headPin, proposal), { blocker: 'head-set-changed' });
  assert.deepEqual(handoff(frozenHeads, headPin, { ...proposal, candidate: drafts.mergedBroken }), { blocker: 'resolution-not-bound' });
  for (const resolution of [
    { ...proposal.resolution, parents: [frozenHeads.restyle] },
    { ...proposal.resolution, headPin: sha('unrelated heads') },
    resolveTo(drafts.restyle),
  ]) {
    const candidate = resolution.candidateSha256 === sha(drafts.restyle) ? drafts.restyle : drafts.resolved;
    assert.deepEqual(handoff(frozenHeads, headPin, { resolution, candidate, retainedResolutionPin: sha(json(resolution)) }),
      { blocker: 'resolution-not-bound' });
  }
  assert.deepEqual(handoff(frozenHeads, headPin, { ...proposal, retainedResolutionPin: sha('stale resolution') }),
    { blocker: 'resolution-not-bound' });
  assert.deepEqual(handoff(frozenHeads, headPin, proposal), { candidateSha256: sha(drafts.resolved) });
});

test('original: withhold on competing drafts, replay mechanics, and verify only keys from the repaired final build', {
  skip: !compiler ? 'not run: set AIO_TEST_PDFLATEX to an absolute installed MiKTeX executable' : false,
}, t => {
  assert.ok(isAbsolute(compiler) && (!scratch || isAbsolute(scratch)));
  const root = mkdtempSync(join(scratch ?? tmpdir(), 'aio-restyle-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (dir, name, bytes) => {
    const path = join(dir, name);
    writeFileSync(path, bytes, { flag: 'wx' });
    return path;
  };
  const archive = join(root, 'archive');
  mkdirSync(archive);
  for (const [id, bytes] of Object.entries(drafts)) write(archive, `${id}.tex`, bytes);
  write(archive, 'heads.json', json(frozenHeads));
  write(archive, 'resolved-review.json', json(resolveTo(drafts.resolved)));
  write(archive, 'merged-broken-review.json', json(resolveTo(drafts.mergedBroken)));
  const before = snapshot(archive);
  const heads = headsFor(...['base', 'restyle', 'competing'].map(id => readFileSync(join(archive, `${id}.tex`))));
  const proposal = id => ({
    candidate: readFileSync(join(archive, `${id}.tex`)),
    resolution: JSON.parse(readFileSync(join(archive, `${id === 'mergedBroken' ? 'merged-broken' : id}-review.json`))),
    retainedResolutionPin: proposalFor(drafts[id]).retainedResolutionPin,
  });
  const workBytes = json({ schemaVersion: 1, records: ['Keep', 'Drop', 'Add'].map(key => ({
    id: `toy-${key}`, title: `Made-up ${key} note`, year: 2024, version: 'fixture edition',
    bibtex: { key, type: 'misc', authors: [{ family: 'Example', given: 'A' }],
      provenance: Object.fromEntries(['title', 'year', 'version', 'author'].map(field =>
        [field, { sourceSha256: sha(inputFiles[2][2]), locator: `Fixture ${key} ${field}` }])) },
  })) });
  const work = write(root, 'worklist.json', workBytes);
  const exporter = new URL('export-reviewed-bibtex.mjs', bib);
  const draft = write(root, 'draft.bib', status(cli(exporter, root, 'export', work), 0));
  const receiptBytes = status(cli(exporter, root, 'round-trip', work, sha(workBytes), draft), 0);
  const receipt = write(root, 'bibliography-receipt.json', receiptBytes);
  const citationRuns = [];
  const buildRuns = [];

  function build(id, pin) {
    assert.equal(sha(drafts[id]), pin);
    assert.equal(before[`${id}.tex`], pin);
    const dir = join(root, id);
    mkdirSync(dir);
    buildRuns.push(id);
    const files = [...inputFiles, ['section', 'paper.tex', drafts[id]]].map(([role, name, bytes]) => {
      const path = write(dir, name, bytes);
      return { role, name, sha256: sha(readFileSync(path)) };
    });
    for (let pass = 1; pass <= 2; pass++) {
      const result = run(compiler, ['--disable-installer', '--disable-write18', '--halt-on-error',
        '--interaction=nonstopmode', 'paper.tex'], dir);
      write(dir, `pass-${pass}.txt`, status(result, 0) + result.stderr);
      write(dir, `pass-${pass}.log`, readFileSync(join(dir, 'paper.log')));
      write(dir, `pass-${pass}.aux`, readFileSync(join(dir, 'paper.aux')));
    }
    const output = join(dir, 'paper.pdf');
    const outputSha256 = sha(readFileSync(output));
    const log = readFileSync(join(dir, 'pass-2.log'), 'utf8');
    const banner = log.split(/\r?\n/, 1)[0];
    const version = /Version ([\w.+-]+) \(MiKTeX ([\w.+-]+(?: NEXT)?)\)/.exec(banner);
    assert.ok(version, `Expected observed MiKTeX/pdfTeX versions in compiler banner: ${banner}`);
    const engine = `pdfTeX-${version[1]}-MiKTeX-${version[2].replace(' ', '-')}`;
    const bibliography = 'latex-thebibliography-fixture-v1';
    const pages = /Output written on paper\.pdf \((\d+) pages?,/.exec(log)?.[1];
    assert.equal(pages, '1');
    const diagnostics = log.split(/\r?\n/).filter(line => /^!?\s*(?:.*\bWarning:|! |Overfull |Underfull )/.test(line)).map(line => {
      const ref = /^LaTeX Warning: Reference `([^']+)' on page \d+ undefined/.exec(line);
      if (ref) return `reference: ${ref[1]}`;
      const cite = /^LaTeX Warning: Citation `([^']+)' on page \d+ undefined/.exec(line);
      if (cite) return `citation: ${cite[1]}`;
      if (line === 'LaTeX Warning: There were undefined references.') return 'reference: unresolved keys remain';
      assert.fail(`Unexpected fixture diagnostic: ${line}`);
    });
    const manifestBytes = record('manuscript-build-inputs', { files });
    const requirementsBytes = record('manuscript-build-requirements', { venueId: 'fictional-tally', engine, bibliography, maxPages: 1 });
    const manifestSha256 = sha(manifestBytes);
    const requirementsSha256 = sha(requirementsBytes);
    const logBytes = ['recorded-manuscript-log v1', `manifest-sha256 ${manifestSha256}`, `engine ${engine}`,
      `bibliography ${bibliography}`, ...diagnostics, 'exit 0', `output ${outputSha256} ${pages}`, ''].join('\n');
    const reviewBytes = record('manuscript-build-review', { manifestSha256, requirementsSha256, logSha256: sha(logBytes),
      outputSha256, warningDecisions: [] });
    const manifest = write(dir, 'manifest.json', manifestBytes);
    const requirements = write(dir, 'requirements.json', requirementsBytes);
    const normalizedLog = write(dir, 'recorded-log.txt', logBytes);
    const review = write(dir, 'review.json', reviewBytes);
    const aux = join(dir, 'pass-2.aux');
    const auxSha256 = sha(readFileSync(aux));
    return { manifestSha256, outputSha256, aux, auxSha256, dir, check: (inputDir = dir) =>
      cli(buildChecker, root, inputDir, manifest, requirements, normalizedLog, output, review, sha(reviewBytes)) };
  }

  function verifyKeys(id, buildEvidence) {
    citationRuns.push(id);
    const aux = readFileSync(buildEvidence.aux);
    assert.equal(sha(aux), buildEvidence.auxSha256);
    // The checked fixture uses only these flat AUX records; indirection or other commands are not silently ignored.
    const lines = aux.toString('utf8').split(/\r?\n/).map(line => line.trim());
    const title = id === 'base' ? 'Sample note' : 'Sample note: compact heading';
    const toc = String.raw`\@writefile{toc}{\contentsline {section}{\numberline {1}${title}}{1}{}\protected@file@percent }`;
    const uses = [];
    for (const line of lines) {
      const citation = /^\\citation\{([A-Za-z]+(?:,[A-Za-z]+)*)\}$/.exec(line);
      if (citation) uses.push(...citation[1].split(','));
      else if (line !== toc) assert.match(line, /^(?:|\\relax|\\bibcite\{[A-Za-z]+\}\{\d+\}|\\newlabel\{sec:note\}\{\{1\}\{1\}(?:\{\}\{section\.1\}\{\})?\}|\\gdef \\@abspage@last\{1\})$/);
    }
    const bytes = json({ schemaVersion: 1, citationKeys: uses });
    const usage = write(buildEvidence.dir, 'usage.json', bytes);
    const checked = JSON.parse(status(cli(new URL('citation-key-preflight.mjs', bib), root, 'manifest', usage, sha(bytes),
      receipt, sha(receiptBytes)), 0));
    assert.equal(checked.usageSha256, sha(bytes));
    assert.equal(checked.bibliographyReceiptSha256, sha(receiptBytes));
    assert.deepEqual(checked.missing, []);
    return checked;
  }

  const baseline = build('base', heads.base);
  assert.equal(JSON.parse(status(baseline.check(), 0)).status, 'recorded-build-checks-current');
  assert.deepEqual(verifyKeys('base', baseline).matched.map(row => row.citationKey), ['Keep', 'Drop']);
  const baselineBefore = snapshot(baseline.dir);

  function replay(id, reviewed = null) {
    const gate = handoff(heads, headPin, reviewed);
    if (gate.blocker) return { blocker: gate.blocker, handoff: 'withheld' };
    const evidence = build(id, gate.candidateSha256);
    const result = evidence.check();
    assert.ifError(result.error);
    const mechanicallyClean = JSON.parse(result.stdout);
    assert.ok([0, 1].includes(result.status), result.stderr);
    assert.equal(mechanicallyClean.manifestSha256, evidence.manifestSha256);
    assert.equal(mechanicallyClean.output.sha256, evidence.outputSha256);
    if (result.status !== 0) return { handoff: 'withheld', evidence, mechanics: mechanicallyClean };
    return { handoff: 'pending-owner-review', evidence, mechanics: mechanicallyClean, keys: verifyKeys(id, evidence) };
  }

  assert.deepEqual(replay('restyle'), { blocker: 'competing-heads', handoff: 'withheld' });
  assert.deepEqual(buildRuns, ['base']);
  assert.deepEqual(citationRuns, ['base']);
  const stillBroken = replay('mergedBroken', proposal('mergedBroken'));
  assert.equal(stillBroken.handoff, 'withheld');
  assert.equal(stillBroken.mechanics.status, 'blocked');
  assert.ok(stillBroken.mechanics.blockers.every(row => row.code === 'unresolved-reference'));
  assert.ok(stillBroken.mechanics.diagnostics.some(row => row.kind === 'reference' && row.message === 'sec:absent'));
  assert.deepEqual(citationRuns, ['base']);
  const brokenBefore = snapshot(stillBroken.evidence.dir);

  const final = replay('resolved', proposal('resolved'));
  assert.deepEqual(buildRuns, ['base', 'mergedBroken', 'resolved']);
  assert.deepEqual(citationRuns, ['base', 'resolved']);
  assert.equal(final.handoff, 'pending-owner-review');
  assert.equal(final.mechanics.status, 'recorded-build-checks-current');
  assert.deepEqual(final.mechanics.diagnostics, []);
  assert.notEqual(final.evidence.manifestSha256, stillBroken.evidence.manifestSha256);
  assert.notEqual(final.evidence.outputSha256, baseline.outputSha256);
  assert.deepEqual(final.keys.matched.map(row => row.citationKey), ['Keep', 'Add']);
  assert.deepEqual(final.keys.unused.map(row => row.citationKey), ['Drop']);
  assert.notEqual(JSON.parse(status(baseline.check(), 0)).logSha256, final.mechanics.logSha256);
  const stale = JSON.parse(status(baseline.check(final.evidence.dir), 1));
  assert.ok(stale.blockers.some(row => row.code === 'changed-input' && row.name === 'paper.tex'));
  assert.deepEqual(snapshot(archive), before);
  assert.deepEqual(snapshot(baseline.dir), baselineBefore);
  assert.deepEqual(snapshot(stillBroken.evidence.dir), brokenBefore);
});
