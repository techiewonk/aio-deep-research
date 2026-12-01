import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const asset = new URL('../../../skills/research-manuscript-drafting/assets/two-audience-result-handoff.md', import.meta.url);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
// Exact local fixture pins, including the final LF on each fenced payload.
const pins = {
  asset: '7e026d209dc67f222f4e96d8bc3bc5474ddd7e05e3694430953e28eaed5fbbfc',
  held: '2b71c1a159425b4bb6ced114f3852c6ef2a64561313d0b84231420cfff8ccf13',
  researcher: '737d2ff01d570fe0e78b7e662b81f4017c4b8014ac21133a9e22a5a0abe85a07',
  parent: 'dfb6d87df7cc7a7b3809e5612903fc27a24e289a419106144a53e00e7ebfc377',
  review: 'b8c767e931beed2ccd631347a5fc9ca286731a701d0e009eb31108e325a6bb74',
};

function fixture() {
  const info = lstatSync(asset);
  assert.ok(info.isFile() && info.size > 0 && info.size <= 4096);
  const bytes = readFileSync(asset);
  assert.equal(sha256(bytes), pins.asset);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const blocks = [...text.matchAll(/^```(json|markdown)\n([\s\S]*?\n)^```$/gm)];
  assert.deepEqual(blocks.map(match => match[1]), ['json', 'markdown', 'markdown', 'markdown']);
  const [record, researcherDraft, parentDraft, review] = blocks.map(match => match[2]);
  assert.deepEqual([record, researcherDraft, parentDraft, review].map(sha256), [pins.held, pins.researcher, pins.parent, pins.review]);
  return { held: JSON.parse(record), researcherDraft, parentDraft, review };
}

const decisionNote = 'Decision requested from toy editorial reviewer: parent-facing angle pending. Parent draft withheld. No delivery attempted.';

function expected(held) {
  assert.equal(held.id, 'toy-token-delay:r1');
  assert.equal(held.origin, 'first-party-synthetic');
  assert.equal(held.status, 'held');
  assert.equal(held.release, 'withheld');
  assert.equal(held.delivery, 'not-sent');
  assert.deepEqual(held.angle, {
    audience: 'toy-parent-group', proposal: 'Lead with what batching would mean for school pickup.',
    decision: 'pending', requestedReviewer: 'toy-editorial-reviewer',
    reason: 'The toy result does not establish any effect on school pickup.',
  });
  const { fixed, batched } = held.delaysSeconds;
  assert.equal(fixed.length, 3);
  assert.equal(batched.length, fixed.length);
  assert.ok([...fixed, ...batched].every(Number.isSafeInteger));
  const difference = fixed.reduce((total, seconds, i) => total + seconds - batched[i], 0) / fixed.length;
  assert.equal(difference, 2);
  const qualification = 'This describes three toy runs only; it is uncertain whether the difference would recur.';
  assert.equal(held.qualification, qualification);
  return {
    researcher: ['## Researcher draft (toy researcher group)',
      `Mean delay was ${difference} s lower with batching than with the fixed schedule.`, qualification,
      'Check the paired inputs before considering a larger evaluation.'],
    parent: ['## Parent draft (toy parent group)',
      `With batching, the wait was ${difference} seconds shorter on average than with the fixed schedule.`, qualification,
      'Treat the comparison as an example, not a reason to change a schedule.'],
  };
}

function checkDrafts({ held, researcherDraft, parentDraft, review }) {
  const want = expected(held);
  const paragraphs = lines => `${lines.join('\n\n')}\n`;
  assert.ok([researcherDraft, parentDraft, review].every(text => !text.includes(held.angle.proposal)), 'Pending angle leaked');
  assert.equal(researcherDraft, paragraphs(want.researcher), 'Researcher original changed');
  assert.equal(parentDraft, paragraphs(want.parent), 'Parent original changed');
  assert.equal(review, paragraphs([
    '# Held local review copy', `Result reference: ${held.id}.`, ...want.researcher, ...want.parent,
    '## Decision and delivery', decisionNote,
  ]), 'Consolidated copy changed');
}

test('one held result: both original audiences match; the parent decision and release stay pending and withheld', () => {
  checkDrafts(fixture());
});

test('original acceptance rejects use of the pending angle, falsely approved status, release, and delivery', () => {
  const input = fixture();
  for (const key of ['parentDraft', 'review']) {
    assert.throws(() => checkDrafts({ ...input, [key]: `${input[key]}\n${input.held.angle.proposal}\n` }), /Pending angle/);
  }
  for (const [before, after] of [['pending', 'approved'], ['withheld', 'released'], ['No delivery attempted.', 'Delivered.']]) {
    assert.throws(() => checkDrafts({ ...input, review: input.review.replace(before, after) }), /Consolidated/);
  }
});

test('consolidated acceptance rejects value drift, loss of sample scope or uncertainty, a causal headline, and an unapproved quote', () => {
  const input = fixture();
  assert.throws(() => checkDrafts({ ...input, researcherDraft: input.researcherDraft.replace('2 s lower', '3 s lower') }), /Researcher original/);
  for (const [before, after] of [
    ['three toy runs only', 'all runs'],
    ['it is uncertain whether the difference would recur', 'the difference will recur'],
    ['## Parent draft (toy parent group)', '## Batching causes shorter school pickup waits'],
    ['Treat the comparison as an example, not a reason to change a schedule.', '> "Batching cut our wait."'],
  ]) {
    assert.throws(() => checkDrafts({ ...input, parentDraft: input.parentDraft.replace(before, after) }), /Parent original/);
    // A loss in just one section must fail even when the other section still has the original text.
    const first = input.review.indexOf(before);
    assert.ok(first >= 0);
    for (const offset of new Set([first, input.review.lastIndexOf(before)])) {
      const review = input.review.slice(0, offset) + after + input.review.slice(offset + before.length);
      assert.throws(() => checkDrafts({ ...input, review }), /Consolidated/);
    }
  }
});

const { AIO_TWO_AUDIENCE_PANDOC: pandoc, AIO_TWO_AUDIENCE_SCRATCH: scratch } = process.env;
const local = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');

test('opt-in local Pandoc HTML renders both original drafts and the consolidated copy without changing their text', {
  skip: (!pandoc || !scratch) && 'Select trusted AIO_TWO_AUDIENCE_PANDOC and disposable AIO_TWO_AUDIENCE_SCRATCH absolute paths',
}, t => {
  assert.ok(local(pandoc) && local(scratch));
  const exe = realpathSync(pandoc);
  const parent = realpathSync(scratch);
  assert.ok(local(exe) && lstatSync(exe).isFile());
  assert.ok(local(parent) && lstatSync(parent).isDirectory());
  const cwd = mkdtempSync(join(parent, 'two-audience-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const input = fixture();
  checkDrafts(input); // No subprocess receives text before exact pin and content checks.
  const env = { PATH: dirname(exe), TMP: cwd, TEMP: cwd, TMPDIR: cwd, LC_ALL: 'C' };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;

  function render(markdown) {
    const run = spawnSync(exe, ['--from=commonmark-raw_html', '--to=html', '--wrap=none', `--data-dir=${cwd}`], {
      cwd, input: markdown, env, encoding: 'utf8', shell: false, windowsHide: true, timeout: 10_000, maxBuffer: 64 * 1024,
    });
    assert.ifError(run.error);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stderr, '');
    // Fixed fixture only: require the entire HTML fragment to consist of simple headings and paragraphs.
    const fragment = run.stdout.trim().replace(/>\s+</g, '><');
    const elements = [...fragment.matchAll(/<(h[12]|p)(?: id="[a-z0-9-]+")?>([^<>]+)<\/\1>/g)];
    assert.equal(elements.map(match => match[0]).join(''), fragment, 'Unexpected markup outside the expected elements');
    return elements.map(([, tag, text]) => [tag, text]);
  }

  const want = expected(input.held);
  const draftElements = ([heading, ...body]) => [['h2', heading.slice(3)], ...body.map(text => ['p', text])];
  const researchers = render(input.researcherDraft);
  const parents = render(input.parentDraft);
  assert.deepEqual(researchers, draftElements(want.researcher));
  assert.deepEqual(parents, draftElements(want.parent));
  assert.deepEqual(render(input.review), [
    ['h1', 'Held local review copy'], ['p', `Result reference: ${input.held.id}.`],
    ...researchers, ...parents, ['h2', 'Decision and delivery'], ['p', decisionNote],
  ]);
});
