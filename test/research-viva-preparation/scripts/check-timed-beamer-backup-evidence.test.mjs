import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { buildExample, readExample } from '../../../skills/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.mjs';

const root = realpathSync(fileURLToPath(new URL('../../../', import.meta.url)));
const { thesisText, plan, planSha256 } = readExample();
const checkpoints = [
  ['00:00', '00:45'], ['00:45', '02:05'], ['02:05', '03:40'], ['03:40', '05:20'], ['05:20', '07:00'], null, null,
];
const anchors = [
  null, null, 'Section 3.1 / Table 1 / row A', 'Section 3.2 / Table 2 / row B', null,
  'Section 2.2 / Table 3 / row C', 'Section 3.2 / Table 2 / row B',
];
const ids = ['M1', 'M2', 'M3', 'M4', 'M5', 'B1', 'B2'];

test('fixed thesis and plan produce editable timed Beamer with untimed backups and exact locators', () => {
  assert.equal(plan.thesisSha256, 'ae03f66511018861268fef045b799ad75a2ecb33d4ade7ce53548eab3adac42e');
  assert.equal(planSha256, '9002c0e29a51741f2e41c9f00756ac9e8693cbd0fbda54293bd7e5a4b29875bc');
  const { source, schedule, mainSeconds, mainFrames, backupFrames } = buildExample(thesisText, plan);
  assert.deepEqual([mainSeconds, mainFrames, backupFrames], [420, 5, 2]);
  assert.deepEqual(schedule.map(frame => frame.id), ids);
  assert.deepEqual(schedule.map(frame => frame.window), checkpoints);
  assert.deepEqual(schedule.map(frame => frame.anchor), anchors);
  assert.match(source, /^\\documentclass\[aspectratio=169\]\{beamer\}/);
  const [talk, appendix, extra] = source.split('\\appendix\n');
  assert.equal(extra, undefined);
  assert.equal([...talk.matchAll(/^\\begin\{frame\}\{/gm)].length, 5);
  assert.equal([...appendix.matchAll(/^\\begin\{frame\}\[noframenumbering\]\{/gm)].length, 2);
  assert.doesNotMatch(appendix, /Main clock:/);
  const blocks = [...source.matchAll(/^\\begin\{frame\}.*?\n([\s\S]*?)^\\end\{frame\}$/gm)];
  assert.equal(blocks.length, ids.length);
  const evidence = new Map(JSON.parse(thesisText).rows.map(row => [row.anchor, row.finding]));
  for (const [i, [, block]] of blocks.entries()) {
    assert.ok(block.includes(`\\note{${plan.frames[i].cue}}`));
    if (anchors[i]) {
      assert.ok(block.includes(`\n${evidence.get(anchors[i])}\n`));
      assert.ok(block.includes(`Evidence: ${anchors[i]}\n`));
    } else assert.doesNotMatch(block, /Evidence:/);
  }
});

test('rejects a main timing overrun and a backup that is assigned speaking time', () => {
  const overrun = structuredClone(plan);
  overrun.frames[4].seconds++;
  assert.throws(() => buildExample(thesisText, overrun), /420 seconds; got 421/);
  const timedBackup = structuredClone(plan);
  timedBackup.frames[5].seconds = 0;
  assert.throws(() => buildExample(thesisText, timedBackup), /B1: backups are excluded/);
});

test('rejects a stale thesis, unresolved locators and replacement result text', () => {
  assert.throws(() => buildExample(thesisText.replace('31 s', '30 s'), plan), /Frozen thesis SHA-256/);
  for (const index of [2, 5]) {
    const unresolved = structuredClone(plan);
    unresolved.frames[index].anchor = 'Section 3.1 / Table 1 / row Z';
    assert.throws(() => buildExample(thesisText, unresolved), /exact frozen thesis locator/);
  }
  const replacement = structuredClone(plan);
  replacement.frames[2].body = 'An unsupported result.';
  assert.throws(() => buildExample(thesisText, replacement), /unexpected or missing fields/);
});

test('a missing asset declaration blocks the text-only source handoff', () => {
  const missing = structuredClone(plan);
  missing.frames[2].asset = 'nonexistent-local-figure.pdf';
  assert.throws(() => buildExample(thesisText, missing), /external assets are not supported/);
});

function localTool(value, expectedName) {
  const local = p => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(p) : /^\/(?!\/)/.test(p);
  assert.ok(value && local(value), `Select an absolute local ${expectedName} executable path`);
  const actual = realpathSync(value);
  const name = process.platform === 'win32' ? `${expectedName}.exe` : expectedName;
  assert.ok(local(actual) && basename(actual).toLowerCase() === name && statSync(actual).isFile(),
    `Select the preinstalled ${name} binary`);
  return actual;
}

function run(exe, args, cwd) {
  const result = spawnSync(exe, args, {
    cwd, env: { ...process.env, TEMP: cwd, TMP: cwd, TMPDIR: cwd, MIKTEX_LOG_DIR: cwd },
    shell: false, windowsHide: true, encoding: 'utf8', timeout: 30_000, maxBuffer: 1024 * 1024,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${basename(exe)} failed:\n${result.stderr}\n${result.stdout}`);
  return result.stdout;
}

const { TIMED_BEAMER_PDFLATEX: compiler, TIMED_BEAMER_PDFTOTEXT: extractor } = process.env;
test('opt-in local PDF preview preserves the main clock, evidence and backup boundary', {
  skip: !compiler && !extractor && 'native PDF preview untested: explicitly select preinstalled compiler and extractor',
}, () => {
  const pdflatex = localTool(compiler, 'pdflatex');
  const pdftotext = localTool(extractor, 'pdftotext');
  const { source, schedule } = buildExample(thesisText, plan);
  const cwd = mkdtempSync(join(root, '.timed-beamer-preview-'));
  try {
    writeFileSync(join(cwd, 'preview.tex'), source, { flag: 'wx' });
    assert.match(run(pdflatex, ['--version'], cwd), /MiKTeX/, 'Expected MiKTeX for these offline flags');
    const flags = ['--disable-installer', '--disable-write18', '--dont-parse-first-line',
      '--halt-on-error', '--interaction=nonstopmode', '--recorder', 'preview.tex'];
    for (let pass = 0; pass < 2; pass++) {
      run(pdflatex, flags, cwd);
      const log = readFileSync(join(cwd, 'preview.log'), 'utf8');
      assert.doesNotMatch(log, /Overfull \\[hv]box/);
      for (const [, file] of readFileSync(join(cwd, 'preview.fls'), 'utf8').matchAll(/^OUTPUT ([^\r\n]+)$/gm)) {
        const rel = relative(cwd, resolve(cwd, file));
        assert.ok(!/^\.\.(?:[\\/]|$)/.test(rel) && !isAbsolute(rel), 'Compiler recorded output outside the build directory');
      }
    }
    const pages = run(pdftotext, ['-enc', 'UTF-8', 'preview.pdf', '-'], cwd).split('\f');
    assert.equal(pages.pop()?.trim(), '');
    assert.equal(pages.length, ids.length);
    for (const [i, raw] of pages.entries()) {
      const page = raw.replace(/\s+/g, ' ').trim();
      assert.ok(page.startsWith(`${ids[i]}: ${schedule[i].title}`), page);
      if (checkpoints[i]) {
        assert.ok(page.includes(`Main clock: ${checkpoints[i].join(' to ')}`), page);
        assert.doesNotMatch(page, /Backup:/);
      } else {
        assert.match(page, /Backup: Q&A only/);
        assert.doesNotMatch(page, /Main clock:/);
      }
      assert.ok(page.includes(schedule[i].body), page);
      if (anchors[i]) assert.ok(page.includes(`Evidence: ${anchors[i]}`), page);
      else assert.doesNotMatch(page, /Evidence:/);
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
