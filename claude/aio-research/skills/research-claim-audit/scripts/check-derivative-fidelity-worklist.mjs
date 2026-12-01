import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const rank = ['association', 'causation'];
const certainty = ['tentative', 'certain'];
const units = new Map([['ms', 0], ['s', 3]]);
const tokens = value => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const phrases = value => ` ${tokens(value).join(' ')} `;

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

function milliseconds({ amount, unit } = {}) {
  invariant(typeof amount === 'string' && /^\d{1,12}(?:\.\d{1,6})?$/.test(amount) && units.has(unit), 'expected a bounded decimal in s or ms');
  const [whole, fractional = ''] = amount.split('.');
  return BigInt(whole + fractional) * 10n ** BigInt(6 - fractional.length + units.get(unit));
}

function validRecord(row) {
  return row && text(row.resultId) && text(row.revision) && text(row.locator) && text(row.text);
}

export function checkDerivativeWorklist(input) {
  invariant(input?.kind === 'derivative-fidelity-worklist' && input.schemaVersion === 1 &&
    Array.isArray(input.results) && input.results.length > 0 && Array.isArray(input.drafts) && input.drafts.length > 0,
  'expected a nonempty derivative-fidelity worklist');
  const results = new Map();
  for (const row of input.results) {
    invariant(validRecord(row) && !results.has(row.resultId) &&
      [row.population, row.uncertainty, row.limitation, row.quotation].every(text) &&
      count(row.count) && count(row.denominator) && row.denominator > 0 && row.count <= row.denominator &&
      rank.includes(row.relation) && certainty.includes(row.certainty), 'invalid or duplicate canonical result');
    const display = milliseconds(row.display);
    results.set(row.resultId, { row, display });
  }

  const seen = new Set();
  const counts = new Map();
  const findings = input.drafts.map(draft => {
    invariant(validRecord(draft) && text(draft.id) && !seen.has(draft.id) && text(draft.brief), 'invalid or duplicate draft');
    seen.add(draft.id);
    const canonical = results.get(draft.resultId);
    invariant(canonical, `no canonical result for draft ${draft.id}`);
    const { row, display } = canonical;
    const issues = [];
    const observed = draft.observed;
    invariant(observed && typeof observed === 'object' && !Array.isArray(observed) &&
      rank.includes(observed.relation) && certainty.includes(observed.certainty), 'expected extracted claim fields');
    const extractedText = phrases(draft.text);
    const includes = value => tokens(value).length > 0 && extractedText.includes(phrases(value));
    if (milliseconds(observed.display) !== display) issues.push('display-value');
    if (observed.count !== row.count) issues.push('count');
    if (observed.denominator !== row.denominator) issues.push('denominator');
    if (observed.population !== row.population || !includes(row.population)) issues.push('population');
    if (!includes(row.uncertainty)) issues.push('uncertainty');
    if (!includes(row.limitation)) issues.push('limitation');
    if (observed.quotation !== row.quotation || !draft.text.includes(row.quotation)) issues.push('quotation');
    if (rank.indexOf(observed.relation) > rank.indexOf(row.relation)) issues.push('stronger-causality');
    if (certainty.indexOf(observed.certainty) > certainty.indexOf(row.certainty)) issues.push('overstated-certainty');
    const vocabulary = draft.vocabulary;
    const prohibitedTerms = [];
    if (vocabulary !== undefined) {
      invariant(vocabulary && [vocabulary.approved, vocabulary.prohibited].every(list =>
        Array.isArray(list) && list.every(term => text(term) && tokens(term).length > 0)), 'invalid brief vocabulary');
      prohibitedTerms.push(...vocabulary.prohibited.filter(includes));
      if (prohibitedTerms.length) issues.push('prohibited-term');
    }
    const wordCount = tokens(draft.text).length;
    if (draft.wordLimit !== undefined) {
      invariant(count(draft.wordLimit) && draft.wordLimit > 0, 'invalid word limit');
      if (wordCount > draft.wordLimit) issues.push('word-limit');
    }
    const occurrence = { draftId: draft.id, brief: draft.brief, revision: draft.revision, locator: draft.locator };
    if (count(observed.count)) {
      const group = counts.get(row.resultId) ?? [];
      group.push({ ...occurrence, count: observed.count });
      counts.set(row.resultId, group);
    }
    return {
      ...occurrence,
      source: row,
      wordCount,
      ...(vocabulary && { approvedTerms: vocabulary.approved, prohibitedTerms }),
      issues,
      status: issues.length ? 'blocked' : 'declared-fields-match',
    };
  });

  const contradictions = [...counts].filter(([, occurrences]) => new Set(occurrences.map(o => o.count)).size > 1)
    .map(([resultId, occurrences]) => ({ source: results.get(resultId).row, occurrences }));
  return {
    status: findings.some(f => f.issues.length) || contradictions.length ? 'blocked' : 'declared-fields-match',
    findings,
    contradictions,
  };
}

// stdin only: nothing is created, sent or published even when declared fields match.
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
// The v0.2.0 entry point re-exports this module. Run the same CLI only when
// either entry point is invoked directly, never on an ordinary import.
const legacyEntry = new URL('./check-derivative-fidelity-worklist.mjs', import.meta.url);
if (process.argv[1] && [import.meta.url, legacyEntry].some(entry => resolve(process.argv[1]) === fileURLToPath(entry))) {
  try {
    const bytes = readFileSync(0);
    const report = checkDerivativeWorklist(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    console.log(JSON.stringify({ inputSha256: createHash('sha256').update(bytes).digest('hex'), ...report }));
    if (report.status === 'blocked') process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
