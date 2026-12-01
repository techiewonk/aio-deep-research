import { triageOpportunity } from './check-catalog-and-opportunity-audit.mjs';
import { ruleConflicts } from './check-documentation-inventory-and-rule-scope.mjs';

const token = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value);

// Check envelope metadata before accessing any summary. Only normalized fictional summaries are in scope.
export function proposeRegression({ revision, skillDigest, pattern, existing, proposed, expected, envelopes }) {
  if (typeof skillDigest !== 'string' || !/^[a-f0-9]{64}$/.test(skillDigest)) {
    throw new Error('Expected a pinned skill digest');
  }
  if (!token(pattern) || typeof expected !== 'string' || !expected.trim()) {
    throw new Error('Expected a failure pattern and regression expectation');
  }
  const cases = [];
  const blocked = [];
  const ids = new Set();
  for (const envelope of envelopes) {
    const { id, kind, permitted, digest } = envelope;
    if (!token(id) || ids.has(id)) throw new Error('Expected unique opaque record IDs');
    ids.add(id);
    if (kind !== 'summary' || permitted !== true || digest !== skillDigest) {
      blocked.push(id);
      continue;
    }
    const { fixture, pattern, cause, score } = envelope.summary;
    if (!token(fixture) || !token(pattern) || !token(cause) || ![0, 1, 2].includes(score)) {
      throw new Error('Expected a sanitized scored summary');
    }
    cases.push({ id, fixture, pattern, cause, score, outcome: score === 2 ? 'passed' : 'failed' });
  }
  const triage = triageOpportunity({ revision, pattern, existing, proposed, cases });
  const support = new Set(triage.evidence);
  const regression = ['extend', 'compose'].includes(triage.decision) ? {
    status: 'proposed', skillDigest, pattern, expected,
    rationale: 'Independent fixtures for the pinned skill repeat the same failure pattern.',
    evidence: cases.filter(row => support.has(row.id)).map(({ id, fixture, score }) => ({ id, fixture, score })),
  } : null;
  return { ...triage, skillDigest, blocked, regression, execution: 'not-performed', changes: 'not-applied' };
}

const segments = path => typeof path === 'string' && path.split('/').every(part =>
  /^[a-zA-Z0-9_.-]+$/.test(part) && part !== '.' && part !== '..');
const within = (scope, path) => scope === '' || path.startsWith(`${scope}/`);
const locator = (path, index) => `${path}:${index + 1}`;

// Interpret only the supplied normalized file lines and caller-declared order, never host behavior.
export function reviewInstructions({ files, precedence, paths, replacement }) {
  const byPath = new Map(files.map(file => [file.path, file]));
  if (byPath.size !== files.length || precedence.length !== files.length
    || new Set(precedence).size !== files.length || !precedence.every(path => byPath.has(path))
    || ![...byPath.keys(), ...paths].every(segments) || new Set(paths).size !== paths.length) {
    throw new Error('Expected normalized paths and a complete highest-to-lowest precedence order');
  }
  const rules = precedence.flatMap(path => {
    const directory = path.split('/').slice(0, -1).join('/');
    return byPath.get(path).lines.flatMap((text, i) => {
      const match = /^([a-z][a-z0-9-]*) = ([a-z][a-z0-9-]*)$/.exec(text);
      return match ? [{ at: locator(path, i), setting: match[1], value: match[2],
        scopes: paths.filter(target => within(directory, target)) }] : [];
    });
  });
  const applicability = paths.map(path => {
    const active = rules.filter(rule => rule.scopes.includes(path));
    const settings = new Set();
    const effective = active.filter(({ setting }) => {
      if (settings.has(setting)) return false;
      settings.add(setting);
      return true;
    }).map(({ setting, value, at }) => ({ setting, value, at }));
    return { path, effective, notApplicable: rules.filter(rule => !rule.scopes.includes(path)).map(rule => rule.at) };
  });
  let proposal = null;
  if (replacement) {
    const { path, line, before, after } = replacement;
    const file = byPath.get(path);
    if (!Number.isSafeInteger(line) || line < 1 || !file || before !== file.lines[line - 1]
      || typeof before !== 'string' || typeof after !== 'string' || before === after || /[\r\n]/.test(before + after)) {
      throw new Error('Replacement must identify a changed single line of a supplied file');
    }
    proposal = { status: 'not-applied', diff: `--- a/${path}\n+++ b/${path}\n@@ -${line},1 +${line},1 @@\n-${before}\n+${after}\n` };
  }
  return { applicability, conflicts: ruleConflicts(rules), proposal, hostBehavior: 'untested' };
}

// Inventory only names supplied standard paths; no text is assumed for an unindexed file.
export function reviewStandard({ rule, exception, fixtures, standards, index }) {
  if (!segments(rule.scope) || !segments(exception.scope) || !within(rule.scope, exception.scope)
    || fixtures.some(row => !segments(row.path) || typeof row.generated !== 'boolean')) {
    throw new Error('Expected a narrower scoped exception and explicit generated-file markers');
  }
  const incorrectExemptions = fixtures.flatMap(({ path, generated, claimedExempt }) => {
    const applies = within(rule.scope, path);
    const exempt = generated && within(exception.scope, path);
    return applies && !exempt && claimedExempt === true ? [{ path, ruleAt: rule.at, exceptionAt: exception.at }] : [];
  });
  return { incorrectExemptions, unindexed: standards.filter(path => !index.includes(path))
    .map(path => ({ path, contents: 'not-inferred' })) };
}
