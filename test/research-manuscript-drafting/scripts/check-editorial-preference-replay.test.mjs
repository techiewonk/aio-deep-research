import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  activePreference, checkSections, editorialFixture, genreFixture, genrePreferences,
  methodsProposal, recurrenceFixture, recurringUpdates, renderGenre,
} from '../../../skills/research-manuscript-drafting/scripts/check-editorial-preference-replay.mjs';

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const confirmed = proposal => ({ authorId: 'toy-author', decision: 'approved', proposalSha256: sha(JSON.stringify(proposal)) });

// Original: voice extract. The test supplies an explicit decision for the exact proposal.
test('quotes permitted technical and neutral samples, then activates only a confirmed preference', () => {
  const { exemplars, permits } = editorialFixture();
  const proposal = methodsProposal(exemplars, permits);
  assert.deepEqual(proposal.quotes, {
    technical: { id: 'technical', sha256: sha('Record the interval in seconds.'), quote: 'Record the interval in seconds.' },
    neutral: { id: 'neutral', sha256: sha('Write down how long it took.'), quote: 'Write down how long it took.' },
  });
  assert.equal(activePreference(proposal), null);
  const approval = confirmed(proposal);
  assert.deepEqual(activePreference(proposal, approval), { section: 'Methods', register: 'technical' });
  assert.equal(activePreference(proposal, { ...approval, decision: 'declined' }), null);
  assert.equal(activePreference({ ...proposal, preference: { section: 'Results', register: 'technical' } }, approval), null);
  assert.doesNotMatch(JSON.stringify(proposal), /unapproved|flawless|Guarantee/);
  assert.equal(methodsProposal(exemplars, [permits[0]]), null);
});

// Original: voice generate. Existing gate tests independently exercise the consolidated criterion.
test('selects the approved Methods register, flags Results drift, and rejects a weaker uncertainty clause', () => {
  const { exemplars, permits } = editorialFixture();
  const proposal = methodsProposal(exemplars, permits);
  const decision = confirmed(proposal);
  const draft = { proposal, decision, methods: 'Record the interval in seconds.', results: 'A stunning triumph for the rehearsal!',
    proposedUncertainty: 'The rehearsal proved a shorter wait.' };
  assert.deepEqual(checkSections(draft), {
    methodsRegister: 'technical', findings: ['Results: register drift', 'frozen-uncertainty-changed'], acceptedUncertainty: null,
  });
  const unchanged = 'The rehearsal suggests a shorter wait; the effect remains uncertain.';
  assert.deepEqual(checkSections({ ...draft, results: 'The rehearsal suggests a shorter wait.', proposedUncertainty: unchanged }), {
    methodsRegister: 'technical', findings: [], acceptedUncertainty: unchanged,
  });
  assert.equal(checkSections({ ...draft, decision: undefined }).methodsRegister, null);
});

// Original: voice learn.
test('proposes only a recurring edit from three draft pairs, leaving the one-off and active profile alone', () => {
  const pairs = recurrenceFixture();
  const before = structuredClone(pairs);
  const updates = recurringUpdates(pairs);
  assert.deepEqual(updates, [{
    preference: { section: 'Methods', before: 'do the reset', after: 'reset the board' }, editIds: ['m1:2', 'm2:4'],
  }]);
  assert.deepEqual(pairs, before);
  const [update] = updates;
  assert.equal(activePreference(update), null);
  assert.deepEqual(activePreference(update, confirmed(update)), update.preference);
  assert.deepEqual(recurringUpdates([pairs[0], { ...pairs[1], section: 'Results' }, pairs[2]]), []);
});

// Original: brand voice.
test('derives shared terminology and separate genre examples from authorized samples', () => {
  const { samples, permits, held } = genreFixture();
  const profile = genrePreferences(samples, permits);
  assert.deepEqual(profile, { term: 'board reset time', preferences: [
    { genre: 'report', firstUse: 'board reset time (BRT)', sourceSha256: sha(samples[0].text) },
    { genre: 'outreach', firstUse: 'board reset time', sourceSha256: sha(samples[1].text) },
  ] });
  assert.equal(renderGenre(profile, 'report', held), 'Board reset time (BRT) was 2 seconds shorter with the blue layout than with the gray layout. The difference may not recur; this was one fictional rehearsal.');
  assert.equal(renderGenre(profile, 'outreach', held), 'Board reset time was 2 seconds shorter with the blue layout than with the gray layout. The difference may not recur; this was one fictional rehearsal.');
});

// Consolidated: brand voice. Same held facts, opposite first-use abbreviation by genre.
test('scopes abbreviation conflicts and preserves an identical effect and caveat without importing exemplar facts', () => {
  const { samples, permits, held } = genreFixture();
  const profile = genrePreferences(samples, permits);
  const report = renderGenre(profile, 'report', held);
  const outreach = renderGenre(profile, 'outreach', held);
  const heldEnding = `${held.effect} ${held.caveat}`;
  assert.equal(report, `Board reset time (BRT) ${heldEnding}`);
  assert.equal(outreach, `Board reset time ${heldEnding}`);
  assert.doesNotMatch(`${report}\n${outreach}`, /19|37|striped|round/);
  assert.equal(renderGenre(profile, 'unreviewed', held), null);
  assert.equal(genrePreferences(samples, [permits[0]]), null);
  const reversed = samples.map(({ genre }, index) => ({ genre, text: samples[1 - index].text }));
  assert.equal(genrePreferences(reversed, permits), null);
  const swapped = genrePreferences(reversed, reversed.map(({ genre, text }) => ({ genre, sha256: sha(text) })));
  assert.equal(renderGenre(swapped, 'report', held), outreach);
  assert.equal(renderGenre(swapped, 'outreach', held), report);
});

test('bundled offline replay observes the decision boundary and reports the rejected edit', () => {
  const script = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-editorial-preference-replay.mjs', import.meta.url));
  const result = JSON.parse(execFileSync(process.execPath, [script], { encoding: 'utf8', timeout: 5000 }));
  assert.equal(result.beforeConfirmation, null);
  assert.deepEqual(result.afterConfirmation, { section: 'Methods', register: 'technical' });
  assert.deepEqual(result.review.findings, ['Results: register drift', 'frozen-uncertainty-changed']);
  assert.equal(result.review.acceptedUncertainty, null);
  assert.equal(result.activeUpdate, null);
  assert.deepEqual(result.pendingUpdate.editIds, ['m1:2', 'm2:4']);
});

test('the released editorial-preference command preserves exports, receipt and usage error', async () => {
  const root = new URL('../../../skills/research-manuscript-drafting/', import.meta.url);
  const old = 'check-editorial-preference-replay.mjs';
  const canonical = 'check-editorial-preference-replay.mjs';
  assert.deepEqual(await import(new URL(`scripts/${old}`, root)), await import(new URL(`scripts/${canonical}`, root)));
  const run = (script, args) => {
    const { error, status, stdout, stderr } = spawnSync(process.execPath, [`../scripts/${script}`, ...args], {
      cwd: new URL('assets/', root), encoding: 'utf8', timeout: 5000,
    });
    assert.ifError(error);
    return { status, stdout, stderr };
  };
  for (const [args, status] of [[[], 0], [['unexpected'], 2]]) {
    const result = run(old, args);
    assert.equal(result.status, status);
    assert.deepEqual(result, run(canonical, args));
  }
});
