import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  audit, extract, profiles, readFixture, shorten,
} from '../../../skills/research-manuscript-drafting/scripts/check-evidence-linked-abstract-replay.mjs';

const source = readFixture();

test('the released abstract command preserves exports, replay and argument rejection', async () => {
  const root = new URL('../../../', import.meta.url);
  const directory = 'skills/research-manuscript-drafting/scripts';
  const old = `${directory}/check-evidence-linked-abstract-replay.mjs`;
  const canonical = `${directory}/check-evidence-linked-abstract-replay.mjs`;
  assert.deepEqual(await import(new URL(old, root)), await import(new URL(canonical, root)));
  const run = (script, args) => {
    const { error, status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], {
      cwd: root, encoding: 'utf8', timeout: 5000,
    });
    assert.ifError(error);
    return { status, stdout, stderr };
  };
  for (const [args, status] of [[['--replay'], 0], [[], 2], [['--replay', 'unexpected'], 2]]) {
    const result = run(old, args);
    assert.equal(result.status, status);
    assert.deepEqual(result, run(canonical, args));
  }
});

const sourceSha = '165facb3869def860b9c2d08eee367e21e953e9dfe9f7da7f1cd27254c8196a6';
const primary = 'Experiments / E1 / Table 1 / primary row';
const secondary = 'Experiments / E2 / Table 2 / secondary row';
const report = (profile, draft) => audit(source, profile, draft);
const primaryRow = draft => draft.flatMap(section => section.excerpts).find(row => row.locator === primary);
const primaryLink = review => review.links.find(row => row.locator === primary);
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');

function expectEvidenceRejection(profile, draft, original, replacement) {
  const changed = structuredClone(draft);
  const row = primaryRow(changed);
  assert.ok(row.text.includes(original));
  row.text = row.text.replace(original, replacement);
  const review = report(profile, changed);
  assert.equal(review.headingsPass, true);
  assert.equal(review.lengthPass, true);
  assert.equal(review.pass, false);
  assert.equal(primaryLink(review), undefined);
  assert.deepEqual(review.findings.map(({ code, locator }) => [code, locator]), [
    ['source-text-mismatch', primary], ['unverified-required-passage', primary],
  ]);
}

const conference = profile => {
  const initial = extract(source, profile, { expanded: true });
  const draft = shorten(source, profile, initial);
  return { initial, draft, review: report(profile, draft) };
};

test('250-word full-paper profile: condense, report locators, reject denominator and unit drift', () => {
  const profile = profiles.paper;
  assert.equal(report(profile, extract(source, profile, { expanded: true })).words, 266);
  const draft = extract(source, profile);
  const review = report(profile, draft);
  assert.equal(review.pass, true);
  assert.deepEqual(review.headings, ['Background', 'Methods', 'Results', 'Limitations', 'Conclusions']);
  assert.equal(review.cap, 250);
  assert.equal(review.words, 88);
  assert.equal(review.sourceSha256, sourceSha);
  assert.deepEqual(review.links.map(row => row.locator), [
    'Introduction / 1', 'Methods / 1', primary, 'Discussion / 1', 'Conclusion / 1',
  ]);
  assert.equal(primaryLink(review).passageSha256, sha(primaryRow(draft).text));
  expectEvidenceRejection(profile, draft, '24 paired trays', '42 paired trays');
  expectEvidenceRejection(profile, draft, '2 mm', '2 cm');
});

test('180-word conference profile: shorten without losing the endpoint; reject missing scope', () => {
  const profile = profiles.callA;
  const { initial, draft, review } = conference(profile);
  assert.equal(review.pass, true);
  assert.equal(review.cap, 180);
  assert.equal(review.words, 177);
  assert.deepEqual(review.headings, ['Objective', 'Methods', 'Results', 'Conclusion']);
  const initialReview = report(profile, initial);
  assert.equal(initialReview.words, 266);
  assert.equal(initialReview.headingsPass, true);
  assert.deepEqual(initialReview.findings, [{ code: 'over-cap' }]);
  assert.deepEqual(primaryRow(draft), primaryRow(initial));
  assert.equal(primaryLink(review).passageSha256, primaryLink(initialReview).passageSha256);
  expectEvidenceRejection(profile, draft, ', under dry bench conditions only', '');
});

test('two venue calls: distinguish headings and caps while preserving the same primary result', () => {
  const a = conference(profiles.callA);
  const b = conference(profiles.callB);
  assert.ok(a.review.pass && b.review.pass);
  assert.deepEqual(b.review.headings, ['Purpose', 'Design', 'Findings', 'Scope and implications']);
  assert.deepEqual([a.review.cap, b.review.cap], [180, 120]);
  assert.deepEqual([a.review.words, b.review.words], [177, 88]);
  assert.deepEqual(primaryRow(a.draft), primaryRow(b.draft));
  assert.equal(a.review.sourceSha256, b.review.sourceSha256);
  assert.equal(primaryLink(a.review).passageSha256, primaryLink(b.review).passageSha256);
  const wrongProfile = report(profiles.callB, a.draft);
  assert.equal(wrongProfile.pass, false);
  assert.equal(wrongProfile.headingsPass, false);
  assert.equal(wrongProfile.lengthPass, false);
  expectEvidenceRejection(profiles.callB, b.draft, '2 mm', '2 metres');
});

test('Chinese 200-word profile: verify E1, its value and unit, and reject a same-number scope drop', () => {
  const profile = profiles.chinese;
  const draft = extract(source, profile);
  const review = report(profile, draft);
  assert.equal(review.pass, true);
  assert.deepEqual(review.headings, ['背景', '方法', '结果', '结论']);
  assert.equal(review.cap, 200);
  const body = draft.flatMap(section => section.excerpts.map(row => row.text)).join('\n');
  const wordSegments = new Intl.Segmenter('zh', { granularity: 'word' }).segment(body);
  assert.equal(review.words, Array.from(wordSegments).filter(row => row.isWordLike).length);
  assert.ok(review.words > body.split(/\s+/u).length && review.words <= 200);
  assert.match(primaryRow(draft).text, /实验 E1 .*减少 2 毫米/u);
  assert.equal(primaryLink(review).locator, primary);
  assert.equal(primaryLink(review).passageSha256, sha(source.passages.find(row => row.locator === primary).zh));
  expectEvidenceRejection(profile, draft, '2 毫米', '2 秒');
  expectEvidenceRejection(profile, draft, '，仅限干燥台架条件', '');
  const changed = structuredClone(draft);
  const row = primaryRow(changed);
  row.locator = secondary;
  row.text = source.passages.find(row => row.locator === secondary).zh;
  const wrongExperiment = report(profile, changed);
  assert.ok(wrongExperiment.headingsPass && wrongExperiment.lengthPass);
  assert.equal(wrongExperiment.pass, false);
  assert.equal(wrongExperiment.links.some(link => link.locator === secondary), true);
  assert.deepEqual(wrongExperiment.findings, [{ code: 'unverified-required-passage', heading: '结果', locator: primary }]);
});
