import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, openSync, readSync } from 'node:fs';
import { test } from 'node:test';

const asset = new URL('../../../skills/research-submission-packaging/assets/held-cover-letter-evidence.md', import.meta.url);
const pins = Object.freeze({
  candidate: '969693c4b263345ba9e7889e853cf69fd71a6faa5b94ad98f3823a8fdd9e0b26',
  checklist: 'd14415129cccf29dbea3355b1dd0ccbee7848ffe9c23e09ff997da5f5183722c',
  review: '5f039b717370bdc04378ff6795c48292e1935558042655f59e325522c5f40a67',
  letter: '5a495c860a0349816508e7d025e47966fd7afc1ee4259cb8b03c8745e41b7ed6',
});
const sha256 = value => createHash('sha256').update(value).digest('hex');

function loadFixture() {
  const bytes = Buffer.alloc(8193);
  const fd = openSync(asset, 'r');
  let length = 0;
  try {
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
  } finally {
    closeSync(fd);
  }
  assert.ok(length < bytes.length, 'fixture exceeds 8 KiB');
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(bytes.subarray(0, length));
  assert.doesNotMatch(source, /\r|﻿/);
  const records = [...source.matchAll(/^```(candidate|checklist|review|letter)\n([\s\S]+?)^```$/gm)];
  assert.deepEqual(records.map(([, name]) => name), Object.keys(pins));
  return Object.freeze(Object.fromEntries(records.map(([, name, payload]) => [name, payload])));
}

function inspectHeldFixture(records) {
  // This replay accepts only the retained rehearsal records, not arbitrary submissions.
  // Never read a replacement pin from the input being checked.
  const changed = Object.keys(pins).filter(name => sha256(records[name]) !== pins[name]);
  if (changed.length) return { state: 'stale', changed };

  const receipt = JSON.parse(records.review);
  const rows = [...records.candidate.matchAll(/^[A-Z] \| (present|absent)$/gm)];
  assert.equal(rows.length, 3);
  const resultText = `${rows.filter(([, label]) => label === 'present').length} of ${rows.length} synthetic records carry an explicit label.`;
  assert.deepEqual(receipt, {
    schemaVersion: 1,
    candidateSha256: sha256(records.candidate),
    checklistSha256: sha256(records.checklist),
    resultLocator: 'Table 1',
    resultText,
    outcome: 'reviewed',
  });
  assert.ok(records.candidate.split('\n').includes(`${receipt.resultLocator} result: ${resultText}`));
  return { state: 'held', changed, resultText, locator: receipt.resultLocator };
}

const original = loadFixture();

test('original acceptance: held letter names the fictional editor, exact reviewed result, dated fit and pending declaration', () => {
  const review = inspectHeldFixture(original);
  assert.equal(review.state, 'held');
  const [title] = original.candidate.match(/^Title: (.+)$/m).slice(1);
  const [recipient, dateLine, rationaleLine, declarationLine] = original.checklist.trimEnd().split('\n');
  const fitDate = dateLine.match(/^Fit reviewed on: (\d{4}-\d{2}-\d{2})$/)[1];
  const declaration = declarationLine.match(/^Required declaration: (.+)$/)[1];
  assert.equal(rationaleLine, 'Fit rationale: The fictional Methods Notes section asks for worked examples that readers can check from a small table.');
  assert.equal(original.letter, [
    '[FICTIONAL LOCAL DRAFT — HELD; DO NOT SEND]',
    recipient.replace(/^Recipient:/, 'To:'),
    `Re: ${title}`,
    '',
    'Dear Methods Notes Editor,',
    '',
    `The note walks readers through a label count they can verify directly: ${review.resultText.slice(0, -1)} (${review.locator}). The fit review of ${fitDate} points to the Methods Notes section because it asks for worked examples readers can check from a small table.`,
    '',
    `Required declaration — ${declaration}: PENDING (not confirmed).`,
    '',
  ].join('\n'));
});

test('consolidated acceptance: a material result or checklist change stales the held letter without refreshing its review', () => {
  assert.equal(inspectHeldFixture(original).state, 'held');
  const revisions = {
    candidate: original.candidate.replace('r1', 'r2').replace('B | present', 'B | absent').replace('2 of 3', '1 of 3'),
    checklist: original.checklist.replace('2026-11-29', '2026-11-30').replace('a small table', 'a supplied appendix'),
  };
  for (const [name, revision] of Object.entries(revisions)) {
    assert.deepEqual(inspectHeldFixture({ ...original, [name]: revision }), { state: 'stale', changed: [name] });
  }
  assert.equal(inspectHeldFixture(original).state, 'held');
});

test('substituting a receipt or inserting an unsupported attestation cannot preserve the held fixture', () => {
  const candidate = original.candidate.replace('r1', 'r2');
  const review = original.review.replace(pins.candidate, sha256(candidate));
  assert.deepEqual(inspectHeldFixture({ ...original, candidate, review }), {
    state: 'stale', changed: ['candidate', 'review'],
  });
  const letter = original.letter.replace('PENDING (not confirmed)', 'CONFIRMED');
  assert.deepEqual(inspectHeldFixture({ ...original, letter }), { state: 'stale', changed: ['letter'] });
});
