import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { briefSha256, checkEditorialProfile, syntheticCase } from './check-editorial-profile-uncertainty-gate.mjs';

export const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
const approvalFor = proposal => ({ decision: 'approved', authorId: 'toy-author', proposalSha256: digest(JSON.stringify(proposal)) });

export function activePreference(proposal, decision) {
  return proposal && decision?.decision === 'approved' && decision.authorId === 'toy-author' &&
    decision.proposalSha256 === digest(JSON.stringify(proposal)) ? proposal.preference : null;
}

export function methodsProposal(exemplars, permits) {
  const gate = checkEditorialProfile({ ...syntheticCase(), exemplars, permits });
  const quotes = ['technical', 'neutral'].map(id => {
    const source = gate.proposedRules.find(rule => rule.source.id === id)?.source;
    return source && { ...source, quote: exemplars.find(sample => sample.id === id).text };
  });
  if (quotes.some(quote => !quote)) return null;
  const [technical, neutral] = quotes;
  if (technical.quote !== 'Record the interval in seconds.' || neutral.quote !== 'Write down how long it took.') return null;
  return { preference: { section: 'Methods', register: 'technical' }, quotes: { technical, neutral } };
}

export function checkSections({ proposal, decision, methods, results, proposedUncertainty }) {
  const preference = activePreference(proposal, decision);
  const methodsRegister = preference?.section === 'Methods' ? preference.register : null;
  const expectedResultsOpener = 'The rehearsal suggests a shorter wait.';
  const fixture = syntheticCase();
  // Even a candidate approved at its own digest must pass the existing freeze gate.
  fixture.revision.uncertainty = proposedUncertainty;
  fixture.revisionApproval.briefSha256 = briefSha256(fixture.revision);
  const gate = checkEditorialProfile(fixture);
  return {
    methodsRegister,
    findings: [
      ...(methodsRegister && methods !== proposal.quotes.technical.quote ? ['Methods: register drift'] : []),
      ...(results !== expectedResultsOpener ? ['Results: register drift'] : []),
      ...gate.findings,
    ],
    acceptedUncertainty: gate.acceptedBrief?.uncertainty ?? null,
  };
}

export function recurringUpdates(pairs) {
  if (pairs.length !== 3 || new Set(pairs.map(pair => pair.id)).size !== 3) throw new TypeError('Expected three distinct toy draft pairs.');
  const edits = new Map();
  for (const { id, section, before, after } of pairs) {
    if (before === after) continue;
    // In this fixture, before/after are exact, located wording changes, not full manuscripts.
    const key = JSON.stringify({ section, before, after });
    if (!edits.has(key)) edits.set(key, []);
    edits.get(key).push(id);
  }
  return [...edits].filter(([, ids]) => ids.length >= 2)
    .map(([key, editIds]) => ({ preference: JSON.parse(key), editIds }));
}

const term = 'board reset time';
const firstUsePattern = /^(board reset time(?: \(BRT\))?) was /;

export function genrePreferences(samples, permits) {
  const preferences = ['report', 'outreach'].map(genre => {
    const matching = samples.filter(entry => entry.genre === genre);
    const permissions = permits.filter(entry => entry.genre === genre);
    if (matching.length !== 1 || permissions.length !== 1) return null;
    const { text } = matching[0];
    const sourceSha256 = digest(text);
    const firstUse = firstUsePattern.exec(text)?.[1];
    if (!firstUse || permissions[0].sha256 !== sourceSha256) return null;
    return { genre, firstUse, sourceSha256 };
  });
  if (preferences.some(preference => !preference)) return null;
  return { term, preferences };
}

export function renderGenre(profile, genre, { effect, caveat }) {
  const style = profile?.preferences.find(preference => preference.genre === genre);
  if (!style) return null;
  // The templates use the genre preference, never the exemplar's outcome or caveat.
  const lead = style.firstUse[0].toUpperCase() + style.firstUse.slice(1);
  return `${lead} ${effect} ${caveat}`;
}

export function editorialFixture() {
  const exemplars = [
    { id: 'technical', text: 'Record the interval in seconds.', proposedRule: 'Use the technical register in Methods.' },
    { id: 'neutral', text: 'Write down how long it took.', proposedRule: 'Use as a neutral contrast for Methods.' },
    { id: 'unapproved', text: 'Promise flawless timing.', proposedRule: 'Guarantee the outcome.' },
  ];
  return { exemplars, permits: exemplars.slice(0, 2).map(({ id, text }) => ({ id, sha256: digest(text) })) };
}

export function recurrenceFixture() {
  return [
    { id: 'm1:2', section: 'Methods', before: 'do the reset', after: 'reset the board' },
    { id: 'm2:4', section: 'Methods', before: 'do the reset', after: 'reset the board' },
    { id: 'r1:1', section: 'Results', before: 'look at the board', after: 'inspect the board' },
  ];
}

export function genreFixture() {
  const samples = [
    { genre: 'report', text: 'board reset time (BRT) was 19 seconds longer on the striped board.' },
    { genre: 'outreach', text: 'board reset time was 37 seconds shorter on the round board.' },
  ];
  return {
    samples,
    permits: samples.map(({ genre, text }) => ({ genre, sha256: digest(text) })),
    held: { effect: 'was 2 seconds shorter with the blue layout than with the gray layout.', caveat: 'The difference may not recur; this was one fictional rehearsal.' },
  };
}

// The v0.2.0 entry re-exports this module; run only when either path is invoked directly.
const invoked = process.argv[1] && pathToFileURL(process.argv[1]).href;
if (invoked === import.meta.url || invoked === new URL('./check-editorial-preference-replay.mjs', import.meta.url).href) {
  if (process.argv.length !== 2) {
    console.error('Supply no arguments; only the bundled fictional case is supported.');
    process.exitCode = 2;
  } else {
    const { exemplars, permits } = editorialFixture();
    const proposal = methodsProposal(exemplars, permits);
    const decision = approvalFor(proposal);
    const review = checkSections({ proposal, decision, methods: 'Record the interval in seconds.',
      results: 'A stunning triumph for the rehearsal!', proposedUncertainty: 'The rehearsal proved a shorter wait.' });
    const [update] = recurringUpdates(recurrenceFixture());
    const genre = genreFixture();
    const profile = genrePreferences(genre.samples, genre.permits);
    console.log(JSON.stringify({ proposal, beforeConfirmation: activePreference(proposal),
      afterConfirmation: activePreference(proposal, decision), review, pendingUpdate: update,
      activeUpdate: activePreference(update), profile,
      report: renderGenre(profile, 'report', genre.held), outreach: renderGenre(profile, 'outreach', genre.held) }, null, 2));
  }
}
