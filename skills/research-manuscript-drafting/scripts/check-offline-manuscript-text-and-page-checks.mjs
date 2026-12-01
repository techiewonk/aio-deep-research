import { createHash } from 'node:crypto';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export function checkPins(source, target, pins) {
  if (sha256(source) !== pins.source) throw new Error('source digest mismatch');
  if (sha256(target) !== pins.target) throw new Error('target digest mismatch');
}

const wordsIn = text => (text.match(/[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g) ?? []).length;
export function textMetrics(text) {
  const words = wordsIn(text);
  const sentences = text.split(/[.!?]+/).filter(segment => wordsIn(segment)).length;
  return { tokenizer: 'ascii-apostrophe/1', words, sentences,
    wordsPerSentence: sentences === 0 ? null : words / sentences,
    readability: sentences === 0 ? 'unavailable' : 'words-per-sentence' };
}

export function exportChapter({ seedId, rows, caveat }) {
  if (!/^[\w-]+$/.test(seedId) || !caveat.trim()) throw new Error('chapter attribution or caveat missing');
  const mean = row => {
    if (!row.length || !row.every(Number.isFinite)) throw new Error('invalid toy counts');
    return row.reduce((sum, value) => sum + value, 0) / row.length;
  };
  const workedMean = mean(rows.A);
  const exerciseDifference = mean(rows.B) - workedMean;
  return `# Comparing two toy rows\n\nSeed: ${seedId}\n\n`
    + `Worked example: A = [${rows.A.join(', ')}]; its mean is **${workedMean}**.\n\n`
    + `Exercise: B = [${rows.B.join(', ')}]. By how much does its mean exceed A's?\n\n`
    + `Answer: **${exerciseDifference}**.\n\nCaveat: ${caveat}\n`;
}

const matches = (text, pattern) => Array.from(text.matchAll(pattern), match => match[0]);
function changed(source, target, patterns) {
  return Object.entries(patterns).flatMap(([kind, regex]) => {
    const before = matches(source, regex), after = matches(target, regex);
    return before.length === after.length && before.every((value, i) => value === after[i])
      ? [] : [{ kind, before, after }];
  });
}

// Only the single-line constructs used by these fixture excerpts, not TeX parsing.
export function texFindings(source, target, pins) {
  checkPins(source, target, pins);
  return changed(source, target, {
    section: /\\section\{[^{}\n]+\}/g, label: /\\label\{[^{}\n]+\}/g,
    citation: /\\cite\{[^{}\n]+\}/g, equation: /\$[^$\n]+\$/g,
  });
}

function anchoredPage(text, anchor) {
  const pages = text.split('\f').map((page, i) => ({ page: i + 1, text: page }));
  const found = pages.flatMap(page => page.text.split('\n').filter(line => line === `{#${anchor}}`).map(() => page));
  if (found.length !== 1) throw new Error(`expected exactly one page anchor: ${anchor}`);
  return found[0];
}

export function pageReview(source, target, pins, anchor) {
  checkPins(source, target, pins);
  const original = anchoredPage(source, anchor), derivative = anchoredPage(target, anchor);
  const location = { anchor, originalPage: original.page, derivativePage: derivative.page };
  const findings = changed(original.text, derivative.text, {
    equation: /\$[^$\n]+\$/g, citation: /\[@[\w-]+\]/g, 'figure-reference': /\[fig:[\w-]+\]/g,
  });
  const originalLines = original.text.split('\n');
  const derivativeLines = derivative.text.split('\n');
  for (const ref of new Set(matches(original.text, /\[fig:[\w-]+\]/g))) {
    const linesOf = lines => lines.flatMap((line, i) => line.includes(ref) ? [i + 1] : []);
    const [originalLine, ...originalRest] = linesOf(originalLines);
    const [derivativeLine, ...derivativeRest] = linesOf(derivativeLines);
    if (originalLine && derivativeLine && !originalRest.length && !derivativeRest.length && originalLine !== derivativeLine) {
      findings.push({ kind: 'figure-reference-reflow', ref, originalLine, derivativeLine });
    }
  }
  return { location, authority: 'original', layout: 'unverified',
    findings: findings.map(finding => ({ ...finding, ...location })) };
}

// Fixture phrase alternatives, not a bilingual dictionary or an inference engine.
const qualifier = {
  source: [['may vary', 'tentative'], ['may be', 'tentative']],
  target: [['peut varier', 'tentative'], ['pourrait être de', 'tentative'],
    ['varie nécessairement', 'certain'], ['est certainement de', 'certain']],
};
const eligibility = {
  source: [['must not be included', 'excluded'], ['must be included', 'included']],
  target: [['ne doivent pas être inclus', 'excluded'], ['doivent être inclus', 'included']],
};
function onePhrase(text, alternatives) {
  const present = alternatives.flatMap(([phrase, meaning]) => text.split(phrase).slice(1).map(() => ({ phrase, meaning })));
  return present.length === 1 ? present[0] : null;
}
function phraseFindings(source, target, lexicon, field) {
  const before = onePhrase(source, lexicon.source), after = onePhrase(target, lexicon.target);
  if (!before || !after) return [{ kind: 'phrase-unresolved', field, owner: 'bilingual-reviewer' }];
  if (before.meaning === after.meaning) return [];
  return [{ kind: field, before, after }];
}

export function strengthenedPageReview(source, target, pins, anchor) {
  const review = pageReview(source, target, pins, anchor);
  const sourcePage = anchoredPage(source, anchor).text, targetPage = anchoredPage(target, anchor).text;
  return { ...review, findings: [...review.findings, ...phraseFindings(sourcePage, targetPage, qualifier, 'qualifier')
    .map(finding => ({ ...finding, ...review.location }))] };
}

const quantity = /\b\d+ (?:ms|s|mg)\b/g;
export function proofTextReview(source, target, pins) {
  checkPins(source, target, pins);
  const findings = [...changed(source, target, { quantity, citation: /\[@[\w-]+\]/g }),
    ...phraseFindings(source, target, qualifier, 'qualifier')];
  return { sourceSha256: pins.source, derivativeSha256: pins.target, findings,
    translation: 'unverified', layout: 'unverified' };
}

export function eligibilityReview(source, target, pins) {
  checkPins(source, target, pins);
  const findings = [...changed(source, target, { quantity }),
    ...phraseFindings(source, target, eligibility, 'eligibility-negation')];
  const openPattern = /\[OPEN: ([^\]\n]+)\]/g;
  const terms = text => Array.from(text.matchAll(openPattern), match => match[1]);
  const targetTerms = new Set(terms(target));
  const open = Array.from(new Set([...terms(source), ...targetTerms]), term => ({
    term, owner: 'bilingual-reviewer', status: 'unresolved', retainedInDerivative: targetTerms.has(term),
  }));
  return { findings, open };
}

// Replay a single exact, declared prefix replacement; never search-and-replace the
// full document. The remaining bytes, including the protected claim, are copied.
export function previewFramingEdit(source, start, before, after) {
  const oldBytes = Buffer.from(before), newBytes = Buffer.from(after);
  if (!oldBytes.length || !Number.isSafeInteger(start) || start < 0 || start + oldBytes.length > source.length
    || !source.subarray(start, start + oldBytes.length).equals(oldBytes)) throw new Error('stale framing anchor');
  return Buffer.concat([source.subarray(0, start), newBytes, source.subarray(start + oldBytes.length)]);
}
