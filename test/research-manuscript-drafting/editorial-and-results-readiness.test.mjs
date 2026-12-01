import assert from 'node:assert/strict';
import { test } from 'node:test';
import { digest, activePreference, editorialFixture, methodsProposal, checkSections, genreFixture, genrePreferences, renderGenre }
  from '../../skills/research-manuscript-drafting/scripts/check-editorial-preference-replay.mjs';
import { editorialFindings, learnPreferences, outreachReadiness, sectionReadiness, reviewComparisons }
  from '../../skills/research-manuscript-drafting/scripts/check-editorial-and-results-readiness.mjs';

const pin = value => digest(JSON.stringify(value));

test('a pinned review separates mandatory notation and novice jargon from optional rhythm; dispositions do not edit', () => {
  const novice = { register: 'novice', notation: 'seconds', rhythm: 'short', explainJargon: true };
  const specialist = { register: 'specialist', notation: 's', rhythm: 'short', explainJargon: false };
  const draft = { register: 'novice', notation: 's', rhythm: 'long', term: 'reset latency', definition: '' };
  const snapshot = structuredClone(draft);
  const decision = { id: 'rhythm', disposition: 'decline', draftSha256: pin(draft), profileSha256: pin(novice) };
  assert.deepEqual(editorialFindings(novice, pin(novice), draft, [decision]), [
    { id: 'notation', severity: 'required', disposition: 'pending', applied: false },
    { id: 'rhythm', severity: 'optional', disposition: 'decline', applied: false },
    { id: 'jargon', severity: 'required', disposition: 'pending', applied: false },
  ]);
  assert.equal(editorialFindings(novice, pin(novice), { ...draft, definition: 'time to reset the board' }, [decision])[1].disposition, 'pending');
  assert.equal(editorialFindings(novice, pin(specialist), draft), null);
  assert.deepEqual(editorialFindings(specialist, pin(specialist), { ...draft, register: 'specialist', rhythm: 'short' }), []);
  assert.deepEqual(draft, snapshot);

  const { exemplars, permits } = editorialFixture();
  const proposal = methodsProposal(exemplars, permits);
  assert.deepEqual(Object.values(proposal.quotes).map(q => q.id), ['technical', 'neutral']);
  assert.equal(activePreference(proposal), null);
  const approval = { authorId: 'toy-author', decision: 'approved', proposalSha256: pin(proposal) };
  const before = { proposal, decision: approval, methods: proposal.quotes.technical.quote,
    results: 'The rehearsal suggests a shorter wait.', proposedUncertainty: 'The rehearsal suggests a shorter wait; the effect remains uncertain.' };
  assert.deepEqual(checkSections(before).findings, []);
  assert.deepEqual(checkSections({ ...before, results: 'A stunning triumph for the rehearsal!' }).findings, ['Results: register drift']);
  assert.equal(checkSections({ ...before, proposedUncertainty: 'The rehearsal proved a shorter wait.' }).acceptedUncertainty, null);
});

test('repeated traits have two located exhibits, a held-out mismatch and no weight for unpermitted text', () => {
  const train = { firstUse: 'board reset time (BRT)', rhythm: 'Check the board.', lead: 'Measure first.' };
  const make = (id, genre, observations, tail) => ({ id, genre, observations, excerpt: `${Object.values(observations).join(' ')} ${tail}` });
  const samples = [make('a', 'report', train, 'Striped boards were 19 seconds slower.'),
    make('b', 'report', train, 'Round boards were 37 seconds faster.'),
    make('c', 'outreach', { ...train, firstUse: 'board reset time' }, 'Square boards were never used.'),
    make('d', 'report', { ...train, rhythm: 'Then take a reading after checking the board.' }, 'Test only.'),
    make('e', 'report', train, 'Guaranteed results.')];
  const permits = samples.slice(0, 4).map(sample => ({ id: sample.id, sha256: pin(sample), purpose: sample.id === 'd' ? 'review' : 'derive' }));
  const result = learnPreferences(samples, permits, 'report');
  assert.deepEqual(result.proposed.map(r => [r.field, r.state, r.links.map(l => [l.id, l.sha256, l.quote])]),
    Object.entries(train).map(([field, value]) => [field, 'proposed', samples.slice(0, 2).map(s => [s.id, pin(s), value])]));
  assert.deepEqual(result.checks.map(c => [c.id, c.field, c.status]),
    [['d', 'firstUse', 'match'], ['d', 'rhythm', 'drift'], ['d', 'lead', 'match']]);
  assert.deepEqual(learnPreferences(samples, permits.slice(1), 'report').proposed, []);
  assert.deepEqual(learnPreferences(samples, permits, 'outreach').proposed, []);
  assert.deepEqual(learnPreferences(samples, permits.slice(0, 3), 'report').checks, []);
  const genre = genreFixture();
  const profile = genrePreferences(genre.samples, genre.permits);
  assert.equal(renderGenre(profile, 'report', genre.held), `Board reset time (BRT) ${genre.held.effect} ${genre.held.caveat}`);
  assert.equal(renderGenre(profile, 'outreach', genre.held), `Board reset time ${genre.held.effect} ${genre.held.caveat}`);
});

test('a local outreach draft is withheld for a rare identifying detail or a missing use decision', () => {
  const record = { origin: 'fictional', redacted: true, reidentification: 'cleared', publicUse: 'recorded',
    resultId: 'rehearsal:r1', comparison: 'The wait was 2 seconds shorter with the blue layout than with the gray layout.',
    sample: 'This describes three toy runs only.', uncertainty: 'The difference may not recur.' };
  const withheld = { status: 'withhold-draft', drafts: [] };
  const rareDetail = { ...record, reidentification: 'unresolved', restrictionNote: 'Only one exhibit used the triangle badge.' };
  assert.deepEqual(outreachReadiness(rareDetail), withheld);
  assert.deepEqual(outreachReadiness({ ...record, publicUse: undefined }), withheld);
  assert.deepEqual(outreachReadiness({ ...record, redacted: false }), withheld);
  const { status, drafts } = outreachReadiness({ ...record, headline: 'The layout caused the improvement', quote: 'It worked!' });
  assert.equal(status, 'local-review-only');
  assert.deepEqual(drafts.map(d => d.audience), ['planners', 'clinicians']);
  assert.notEqual(drafts[0].takeaway, drafts[1].takeaway);
  for (const { audience, takeaway, ...result } of drafts) assert.deepEqual(result, {
    resultId: record.resultId, comparison: record.comparison, sample: record.sample, uncertainty: record.uncertainty,
    interpretation: 'The comparison does not establish cause.',
  });
  assert.match(drafts[1].takeaway, /not advice for an individual/);
});

test('reseed preserves a reviewed row, honors only a matching exception, and routes subsection gaps', () => {
  const outline = [{ id: 'paired', slots: [{ key: 'main', required: true }] },
    { id: 'exception', slots: [{ key: 'main', required: true }, { key: 'extra', required: false }] },
    { id: 'manual', slots: [{ key: 'main', required: true }] }];
  const note = (section, source) => ({ section, slot: 'main', source, locator: `${source}:L2` });
  const notes = [note('paired', 'p1'), note('paired', 'p2'), note('exception', 'e1'), note('manual', 'm1')];
  const previous = [{ id: 'manual', reviewed: true, proseNote: 'Preserve this reviewed wording.', bindings: [
    { slot: 'main', source: 'm1', locator: 'm1:L2' },
  ] }];
  const exceptions = [{ section: 'exception', slot: 'main', source: 'e1', decision: 'approved', reason: 'Only fixture record available.' }];
  const first = sectionReadiness(outline, notes, previous, exceptions);
  assert.deepEqual(first.map(r => r.ready), [true, true, false]);
  assert.deepEqual(first[1].missing, [{ slot: 'extra', severity: 'warning', route: 'extraction' }]);
  assert.deepEqual(first[2].missing, [{ slot: 'main', severity: 'blocker', route: 'extraction' }]);
  const revised = [...notes, note('manual', 'm2')];
  const input = structuredClone([outline, revised, previous, exceptions]);
  const second = sectionReadiness(outline, revised, previous, exceptions);
  assert.deepEqual(second.map(r => r.ready), [true, true, false]);
  assert.deepEqual(second[2].row, previous[0]);
  assert.deepEqual(second[2].missing, [{ slot: 'main', severity: 'blocker', route: 'mapping' }]);
  assert.deepEqual([outline, revised, previous, exceptions], input);
  assert.equal(sectionReadiness(outline, revised, previous, [{ ...exceptions[0], source: 'other' }])[1].ready, false);
});

function resultsFixture() {
  const run = (id, role, family, estimate, interval, extra = {}) => ({ id, role, family, estimate, interval,
    method: 'fixture paired summaries', locator: `runs/${id}:r1`, unit: 'seconds', origin: 'original', baseline: null,
    deltaKind: null, assumption: null, ...extra });
  const held = { method: 'fixture paired summaries', qualification: 'La comparación observacional no demuestra causalidad.', runs: [
    run('pooled-delay', 'primary', 'comparación principal', 9, [8, 10], { baseline: 10, deltaKind: 'relative' }),
    run('pooled-reset', 'supporting', 'ablación', 8, [7, 9]),
    run('check-room', 'validation', 'generalización', 9, [7, 11], { origin: 'independent' }),
    run('balanced-rooms', 'sensitivity', 'comparación principal', 7, [6, 8], { assumption: 'comparable room assignment' }),
  ] };
  const draft = { locale: 'es', method: held.method, interpretation: held.qualification, rows: held.runs.map(row => ({
    ...structuredClone(row), delta: row.baseline === null ? null : -10,
    caption: row.origin === 'independent' ? 'Reproducción independiente' : 'Resultado original',
  })) };
  return { held, draft };
}

test('comparative Results keep methods, run-specific intervals, baseline deltas, captions and assumptions tied to their roles', () => {
  const { held, draft } = resultsFixture();
  assert.deepEqual(reviewComparisons(held, draft), []);
  const wrong = patch => {
    const candidate = structuredClone(draft);
    patch(candidate);
    return reviewComparisons(held, candidate);
  };
  assert.deepEqual(wrong(c => { c.rows[0].deltaKind = 'absolute'; }), ['pooled-delay:delta']);
  assert.deepEqual(wrong(c => { c.rows[0].baseline = 12; c.rows[0].delta = -25; }), ['pooled-delay:baseline', 'pooled-delay:delta']);
  assert.deepEqual(wrong(c => { c.rows[0].interval = c.rows[1].interval; c.method = 'different method'; }), ['methods-mismatch', 'pooled-delay:interval']);
  assert.deepEqual(wrong(c => { c.rows[2].caption = 'Resultado original'; }), ['check-room:caption']);
  assert.deepEqual(wrong(c => { c.rows[3].role = 'primary'; }), ['balanced-rooms:role', 'result-order']);
  assert.deepEqual(wrong(c => { c.rows[3].assumption = null; c.interpretation = 'La disposición causó la diferencia.'; }), ['balanced-rooms:assumption', 'interpretation']);
});
