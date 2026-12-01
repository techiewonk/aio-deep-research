import assert from 'node:assert/strict';
import test from 'node:test';
import { digest } from '../../skills/research-figure-planning/scripts/check-offline-figure-handoffs.mjs';
import {
  draftConferenceHandoff, hypotheticalExplainerPage, hypotheticalPrompt, hypotheticalReadout, posterPrintReceipt,
} from '../../skills/research-figure-planning/scripts/check-conference-handoffs-and-print-receipts.mjs';

const file = bytes => ({ bytes, sha256: digest(bytes) });
const data = {
  question: 'How many cards fit in the toy bins?',
  findings: [{ label: 'Small bin stack', value: 4, unit: 'cards', locator: 'results:small' },
    { label: 'Large bin stack', value: 7, unit: 'cards', locator: 'results:large' }],
  nullFinding: { text: 'Turning the empty lid did not change the count.', locator: 'results:lid' },
  limitation: 'Only two toy bins were tried.',
};

test('the five-minute outline, poster skeleton and plain-language draft retain the same pinned results and qualifications', () => {
  const study = file(JSON.stringify(data));
  const { outline, poster, plainLanguage } = draftConferenceHandoff(study);
  assert.equal(outline.segments.reduce((sum, s) => sum + s.seconds, 0), 300);
  const results = [{ text: 'Small bin stack: 4 cards.', locator: 'results:small' },
    { text: 'Large bin stack: 7 cards.', locator: 'results:large' }];
  for (const draft of [outline, poster, plainLanguage]) {
    assert.equal(draft.scope, 'local-draft');
    assert.equal(draft.release, 'unapproved-for-release');
    assert.equal(draft.studySha256, study.sha256);
  }
  for (const [q, r, c] of [outline.segments, [poster.panels, poster.panels, poster.panels],
    [plainLanguage, plainLanguage, plainLanguage]]) {
    assert.equal(q.question, data.question);
    assert.deepEqual(r.results, results);
    assert.deepEqual(c.nullFinding, data.nullFinding);
    assert.equal(c.limitation, data.limitation);
  }
  assert.throws(() => draftConferenceHandoff({ ...study, bytes: '{}' }), /revision does not match/);
  assert.throws(() => draftConferenceHandoff(file(JSON.stringify({ ...data, nullFinding: undefined }))), /located null/);
  assert.throws(() => draftConferenceHandoff(file(JSON.stringify({ ...data,
    findings: data.findings.map(f => ({ ...f, locator: 'duplicate' })) }))), /located results/);
});

test('the prediction and direction mark use a common hypothetical calculation, without a browser or a learner', () => {
  assert.match(hypotheticalPrompt, /^Predict the direction:.*hypothetical/);
  const page = hypotheticalExplainerPage();
  assert.ok(page.includes(hypotheticalPrompt));
  assert.equal((page.match(/<input\b/g) ?? []).length, 1);
  assert.match(page, /type="range"[^>]*value="2"/);
  assert.match(page, /<output aria-live="polite"><\/output>/);
  assert.doesNotMatch(page, /\b(?:src|href)=/);
  assert.ok(page.includes(hypotheticalReadout.toString()));
  for (const [input, count, delta, direction, mark] of [[1, 4, -4, 'down', '↓'], [2, 8, 0, 'unchanged', '→'], [3, 12, 4, 'up', '↑']]) {
    assert.deepEqual(hypotheticalReadout(input), { count, delta, direction, mark,
      text: `Hypothetical: ${count} cards; ${direction} relative to 8.` });
  }
  for (const n of [0, 4, 1.5, '2']) assert.throws(() => hypotheticalReadout(n), /whole number/);
});

function printFixture(revision) {
  // These are authored receipt records, not PDF bytes or measured render observations.
  const asset = file('fictional card-figure asset');
  const printable = file(`fictional printable byte identity ${revision}`);
  return { asset, printable, spec: { widthMm: 254, heightMm: 508, minLabelPt: 16, expectedAssetSha256: asset.sha256 },
    observation: { printableSha256: printable.sha256, placedAssetSha256: asset.sha256,
      scale: 1, mediaBoxPt: [0, 0, 720, 1440], trimBoxPt: [10, 10, 710, 1430],
      caption: { boundsPt: [12, 150, 80, 180], clipped: false },
      footer: { boundsPt: [12, 12, 80, 30], clipped: false }, minObservedLabelPt: 16 } };
}

test('poster proof gates check media, caption, trim crossing, label size and asset changes independently', () => {
  const bad = printFixture('before');
  bad.observation.mediaBoxPt[3] = 1450;
  bad.observation.caption.clipped = true;
  bad.observation.footer.boundsPt[1] = 8;
  bad.observation.minObservedLabelPt = 15;
  bad.observation.placedAssetSha256 = digest('different revision');
  assert.deepEqual(posterPrintReceipt(bad), { status: 'blocked', issues: ['placed-asset-not-bound',
    'wrong-media-box', 'caption-clipped-or-unobserved', 'footer-clipped-or-unobserved', 'undersized-or-unobserved-label'] });
  bad.observation.mediaBoxPt[3] = 1440;
  assert.ok(posterPrintReceipt(bad).issues.includes('footer-clipped-or-unobserved'));
  assert.ok(!posterPrintReceipt(bad).issues.includes('wrong-media-box'));
  const corrected = printFixture('after');
  assert.deepEqual(posterPrintReceipt(corrected), { status: 'supplied-record-only', issues: [],
    assetSha256: corrected.asset.sha256, printableSha256: corrected.printable.sha256 });
  assert.deepEqual(posterPrintReceipt({ ...corrected, observation: bad.observation }),
    { status: 'untested', issues: ['missing-or-stale-print-observation'] });
  assert.deepEqual(posterPrintReceipt({ ...corrected, asset: file('unexpected asset') }),
    { status: 'untested', issues: ['unexpected-source-asset', 'missing-or-stale-print-observation'] });
  assert.deepEqual(posterPrintReceipt({ ...corrected, printable: { ...corrected.printable, bytes: 'swapped bytes' } }),
    { status: 'untested', issues: ['printable-pin', 'missing-or-stale-print-observation'] });
});
