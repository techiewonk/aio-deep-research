import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

// Known shapes only: these examples inspect fixed synthetic bytes, not arbitrary HTML or prose.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const jsonBytes = value => Buffer.from(JSON.stringify(value));
const pin = bytes => ({ bytes, sha256: sha(bytes) });
function readPinned(bytes, expected) {
  assert.equal(sha(bytes), expected, 'review is not for these exact bytes');
  return bytes.toString('utf8');
}
function exportCopy(head, slides) {
  return pin(Buffer.from(`<!doctype html><html><head><meta charset="utf-8"><title>Synthetic review copy</title>${head}</head><body>${slides}</body></html>`));
}
function reviewCopy(copy, inspect) {
  const html = readPinned(copy.bytes, copy.sha256);
  return { exportSha256: copy.sha256, ...inspect(html) };
}

function source(revision, field, value) {
  const held = pin(jsonBytes({ revision, [field]: value }));
  return { ...held, ref: { revision, locator: `/${field}`, sha256: held.sha256 } };
}
function resolve(sources, ref) {
  const held = sources.get(ref.revision);
  assert.ok(held, 'unknown source revision');
  const fields = JSON.parse(readPinned(held.bytes, ref.sha256));
  assert.equal(fields.revision, ref.revision);
  assert.match(ref.locator, /^\/[a-z]+$/);
  const field = ref.locator.slice(1);
  assert.ok(Object.hasOwn(fields, field) && field !== 'revision');
  return fields[field];
}

test('original: three approved claims in a 90-second storyboard; one narration/display mismatch', () => {
  const approved = [
    source('setup-v1', 'samples', 6),
    source('method-v2', 'rounds', 2),
    source('result-v1', 'pairs', 3),
  ];
  const sources = new Map(approved.map(held => [held.ref.revision, held]));
  const scene = (id, from, to, held, label, spoken, shown) => ({
    id, from, to,
    narration: { text: `The fixture used ${spoken} ${label}.`, value: spoken, ref: { ...held.ref } },
    figure: { label: `${label}: ${shown}`, value: shown, ref: { ...held.ref } },
  });
  const storyboard = pin(jsonBytes([
    scene('setup', 0, 20, approved[0], 'samples', 6, 6),
    scene('method', 20, 55, approved[1], 'rounds', 4, 2),
    scene('result', 55, 90, approved[2], 'pairs', 3, 3),
  ]));
  const rows = JSON.parse(readPinned(storyboard.bytes, storyboard.sha256));
  assert.deepEqual(rows.map(row => [row.from, row.to]), [[0, 20], [20, 55], [55, 90]]);
  assert.deepEqual(rows.map(row => row.figure.ref), approved.map(held => held.ref));
  const findings = rows.flatMap(({ id, narration, figure }) => {
    assert.deepEqual(narration.ref, figure.ref);
    assert.equal(figure.value, resolve(sources, figure.ref));
    assert.equal(figure.value, resolve(sources, narration.ref));
    return narration.value !== figure.value
      ? [{ id, code: 'narration-display-mismatch', spoken: narration.text, displayed: figure.label }] : [];
  });
  assert.deepEqual(findings, [{ id: 'method', code: 'narration-display-mismatch',
    spoken: 'The fixture used 4 rounds.', displayed: 'rounds: 2' }]);
  assert.throws(() => resolve(sources, { ...approved[1].ref, sha256: approved[0].sha256 }), /exact bytes/);
});

test('original: two bounded figure tasks; stale source and absent reviewer hold the exact draft', () => {
  const shown = {
    setup: { revision: 'setup-v1', graphic: 'Panel A: setup marker' },
    result: { revision: 'result-v1', graphic: 'Panel B: prior result marker' },
  };
  const current = {
    setup: pin(jsonBytes(shown.setup)),
    result: pin(jsonBytes({ revision: 'result-v2', graphic: 'Panel B: revised result marker' })),
  };
  const copy = exportCopy('', Object.entries(shown).map(([id, { revision, graphic }]) =>
    `<section id="${id}"><figure data-revision="${revision}">${graphic}</figure></section>`).join(''));
  // A proposal, not dispatch: at most two preparers, one independent reviewer; solo is triage only.
  const plan = {
    maxParallelPreparers: 2,
    maxIndependentReviewers: 1,
    fallback: { role: 'solo-preparer', scope: 'inventory and mark holds only' },
    tasks: [
      { slide: 'setup', prep: 'local-builder-a', reviewAfter: 'setup-prepared', reviewer: 'local-reviewer', priorReviewExportSha256: copy.sha256 },
      { slide: 'result', prep: 'local-builder-b', reviewAfter: 'result-prepared', reviewer: 'local-reviewer', priorReviewExportSha256: null },
    ],
    reviewerAvailable: false,
  };
  assert.equal(new Set(plan.tasks.map(task => task.prep)).size, plan.maxParallelPreparers);
  assert.equal(new Set(plan.tasks.map(task => task.reviewer)).size, plan.maxIndependentReviewers);
  const inspect = html => ({ slides: plan.tasks.map(task => {
    const { slide } = task;
    assert.equal(task.reviewAfter, `${slide}-prepared`);
    assert.notEqual(task.reviewer, task.prep);
    const [, revision, graphic] = html.match(new RegExp(`<section id="${slide}"><figure data-revision="([^"]+)">([^<]+)</figure></section>`));
    const reasons = [];
    readPinned(current[slide].bytes, current[slide].sha256);
    if (sha(jsonBytes({ revision, graphic })) !== current[slide].sha256) reasons.push('stale-figure-source');
    const needsReview = task.priorReviewExportSha256 !== copy.sha256;
    if (needsReview) reasons.push(plan.reviewerAvailable ? 'no-review-for-export' : 'reviewer-unavailable');
    return { slide, status: reasons.length ? 'unverified' : 'fixture-checks-clear', reasons,
      fallback: needsReview && !plan.reviewerAvailable ? plan.fallback : null };
  }) });
  assert.deepEqual(reviewCopy(copy, inspect), { exportSha256: copy.sha256, slides: [
    { slide: 'setup', status: 'fixture-checks-clear', reasons: [], fallback: null },
    { slide: 'result', status: 'unverified', reasons: ['stale-figure-source', 'reviewer-unavailable'],
      fallback: { role: 'solo-preparer', scope: 'inventory and mark holds only' } },
  ] });
  assert.throws(() => reviewCopy({ ...copy, bytes: Buffer.concat([copy.bytes, Buffer.from(' ')]) }, inspect), /exact bytes/);
});

test('original: hidden slide, empty core note, and unplayed media remain separate coverage entries', () => {
  // The element is present but has no playable payload. No browser or player opens this copy.
  const copy = exportCopy('', '<section id="core"><video id="demo" preload="none"></video></section><section id="backup" hidden>Appendix</section>');
  const notes = pin(jsonBytes({ core: '', backup: 'Only if asked.' }));
  const noteRows = JSON.parse(readPinned(notes.bytes, notes.sha256));
  const report = reviewCopy(copy, html => {
    const [, hiddenId] = html.match(/<section id="([^"]+)" hidden>/);
    const [, coreId, mediaId] = html.match(/<section id="([^"]+)"><video id="([^"]+)" preload="none"><\/video>/);
    const playbackObservations = new Map();
    return { notesSha256: notes.sha256, entries: [
      { slide: hiddenId, check: 'visibility', status: 'hidden' },
      { slide: coreId, check: 'speaker-note', status: noteRows[coreId] === '' ? 'empty' : 'present' },
      { slide: coreId, media: mediaId, check: 'playback', status: playbackObservations.get(mediaId) ?? 'not-tested' },
    ] };
  });
  assert.deepEqual(report, { exportSha256: copy.sha256, notesSha256: notes.sha256, entries: [
    { slide: 'backup', check: 'visibility', status: 'hidden' },
    { slide: 'core', check: 'speaker-note', status: 'empty' },
    { slide: 'core', media: 'demo', check: 'playback', status: 'not-tested' },
  ] });
});

test('original: a grounded caption does not excuse an overstrong note or hidden author metadata', () => {
  const held = source('pilot-v1', 'caption', 'The marker appeared in one bench run.');
  const refs = new Map([[held.ref.revision, held]]);
  const draft = exportCopy('<meta name="author" content="Fictional Fixture Author">',
    '<section id="result"><figure><figcaption>The marker appeared in one bench run.</figcaption></figure></section>');
  const notes = pin(jsonBytes({ result: 'The marker always appears.' }));
  const report = reviewCopy(draft, html => {
    const [, slide, caption] = html.match(/<section id="([^"]+)"><figure><figcaption>([^<]+)<\/figcaption>/);
    const grounded = resolve(refs, held.ref);
    const note = JSON.parse(readPinned(notes.bytes, notes.sha256))[slide];
    const findings = [];
    assert.equal(caption, grounded);
    // Fixture-specific scope comparison, not natural-language entailment or an author scan.
    if (note.includes('always') && grounded.includes('one bench run')) findings.push({ slide, code: 'note-exceeds-source-scope' });
    if (/<meta name="author" content="[^"]+">/.test(html)) findings.push({ field: 'meta[name=author]', code: 'identifying-metadata' });
    return { notesSha256: notes.sha256, captionSource: held.ref, findings };
  });
  assert.deepEqual(report, { exportSha256: draft.sha256, notesSha256: notes.sha256, captionSource: held.ref, findings: [
    { slide: 'result', code: 'note-exceeds-source-scope' },
    { field: 'meta[name=author]', code: 'identifying-metadata' },
  ] });
  assert.doesNotMatch(draft.bytes.toString(), /always appears/);
});
