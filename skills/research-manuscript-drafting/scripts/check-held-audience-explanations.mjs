import { createHash } from 'node:crypto';

// This fixture does not judge arbitrary paraphrases or analogies.
const renderers = new Map([
  ['novice', item => `Put the ${item} into groups, then count how many are in each group. This does not tell you how many there will be next time.`],
  ['specialist', item => `The procedure sorts ${item} and reports observed counts by group; it does not estimate future counts.`],
]);
const allowedAnalogy = 'It is like tallying the contents of each sorted pile.';
const bounded = value => typeof value === 'string' && value.length <= 256 && value.trim() !== '';

export function explainMethods({ held, pin, audiences, analogies = [] }) {
  const { revision, locator, passage } = held ?? {};
  if (![revision, locator, passage].every(bounded) ||
      createHash('sha256').update(JSON.stringify([revision, locator, passage]), 'utf8').digest('hex') !== pin) {
    throw new TypeError('Missing or stale methods pin.');
  }
  const match = /^The procedure sorts (cards|tiles) into groups and counts the \1 in each group\. It does not predict future counts\.$/u.exec(passage);
  if (!match || match[0] !== passage) throw new TypeError('Unsupported toy methods passage.');
  if (!Array.isArray(audiences) || audiences.length !== 2 ||
      new Set(audiences).size !== 2 || ![...audiences].every(audience => renderers.has(audience))) {
    throw new TypeError('Expected novice and specialist audiences.');
  }
  if (!Array.isArray(analogies) || analogies.length > 8 ||
      ![...analogies].every(proposal => renderers.has(proposal?.audience) && bounded(proposal.text))) {
    throw new TypeError('Invalid toy analogy proposals.');
  }

  const findings = analogies.filter(({ text }) => text !== allowedAnalogy).map(({ audience, text }) => ({
    audience, text, code: 'unsupported-analogy', reason: 'Only the exact tally analogy is supported by this fixture; the method describes observed counts, not future counts.',
  }));
  const explanations = audiences.map(audience => {
    const text = renderers.get(audience)(match[1]);
    const analogy = analogies.some(p => p.audience === audience && p.text === allowedAnalogy) ? ` ${allowedAnalogy}` : '';
    return { audience, copy: `${text}${analogy} [${revision}, ${locator}]`, source: { revision, locator, sha256: pin } };
  });
  return { explanations, findings };
}
