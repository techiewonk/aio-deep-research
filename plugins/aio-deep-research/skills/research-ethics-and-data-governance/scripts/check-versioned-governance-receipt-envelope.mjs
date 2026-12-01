import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const fail = () => { throw new Error('Invalid synthetic review input'); };
const check = value => { if (!value) fail(); };
const object = (value, ...keys) => {
  check(value && Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)));
  return value;
};
const list = (value, parse) => {
  check(Array.isArray(value) && value.length <= 64);
  return Array.from(value, parse);
};
const token = value => {
  check(typeof value === 'string' && /^syn-[a-z0-9]+(?:-[a-z0-9]+)*(?![\s\S])/.test(value) && value.length <= 80);
  return value;
};
const maybeToken = value => value === null ? null : token(value);
const text = (value, max = 512) => {
  check(typeof value === 'string' && value.trim().length > 0 && value.length <= max);
  return value;
};
const oneOf = (value, choices) => { check(choices.includes(value)); return value; };
const day = value => {
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?![\s\S])/.test(value));
  const date = Date.parse(value);
  check(Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value);
  return date;
};
const locator = value => {
  const { document, revision, clause } = object(value, 'document', 'revision', 'clause');
  return { document: token(document), revision: token(revision), clause: token(clause) };
};
const indexed = (rows, key) => {
  const result = new Map(rows.map(row => [key(row), row]));
  check(result.size === rows.length);
  return result;
};

export function reviewSensitiveNote(input) {
  const { candidateId, revision, note } = object(input, 'candidateId', 'revision', 'note');
  const candidate = { id: token(candidateId), revision: token(revision),
    noteSha256: createHash('sha256').update(text(note, 8192), 'utf16le').digest('hex') };
  const rules = [
    ['direct-identifier', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.example(?![A-Z0-9_-]|\.[A-Z0-9])/gi],
    ['indirect-time-category', /\b(?:[01]\d|2[0-3]):[0-5]\d[ \t]+\[cohort:[a-z0-9-]+\]/gi],
  ];
  const findings = rules.flatMap(([code, pattern]) => [...note.matchAll(pattern)].map(match => ({
    code, start: match.index, end: match.index + match[0].length,
  }))).sort((a, b) => a.start - b.start);
  return { candidate, findings, release: 'held-for-steward-review' };
}

export function reviewSafetySheets(input) {
  const { inventory, sheets } = object(input, 'inventory', 'sheets');
  const records = (rows, isSheet) => indexed(list(rows, row => {
    object(row, 'id', 'group', 'source', ...(isSheet ? ['revision'] : []));
    return { id: token(row.id), group: token(row.group), source: locator(row.source),
      ...(isSheet && { revision: maybeToken(row.revision) }) };
  }), row => row.id);
  const items = records(inventory, false);
  const metadata = records(sheets, true);
  check([...metadata.keys()].every(id => items.has(id)));
  const findings = [];
  for (const [id, item] of items) {
    const sheet = metadata.get(id);
    if (!sheet) findings.push({ id, code: 'missing-sheet', sources: [item.source] });
    else {
      if (sheet.revision === null) findings.push({ id, code: 'missing-sheet-revision', sources: [sheet.source] });
      if (item.group !== sheet.group) findings.push({ id, code: 'grouping-label-conflict', sources: [item.source, sheet.source] });
    }
  }
  return { findings, adjudication: 'authorized-human-review-pending' };
}

function scope(value) {
  const { use, groups, controls } = object(value, 'use', 'groups', 'controls');
  const affected = indexed(list(groups, group => token(group)), id => id);
  const links = list(controls, row => {
    const { group, control, source } = object(row, 'group', 'control', 'source');
    check(affected.has(group));
    return { group, control: token(control), source: locator(source) };
  });
  indexed(links, row => `${row.group}:${row.control}`);
  check(affected.size && [...affected.keys()].every(group => links.some(link => link.group === group)));
  return { use: token(use), groups: [...affected.keys()], controls: links };
}

export function reviewImpactRegister(input) {
  const { systems, proposals } = object(input, 'systems', 'proposals');
  const current = indexed(list(systems, row => {
    const { id, owner, revision, assessedScope, disposition, reviewedOn, decisionSource } = object(row,
      'id', 'owner', 'revision', 'assessedScope', 'disposition', 'reviewedOn', 'decisionSource');
    day(reviewedOn);
    return { id: token(id), owner: token(owner), revision: token(revision), assessedScope: scope(assessedScope),
      disposition: token(disposition), reviewedOn, decisionSource: locator(decisionSource) };
  }), row => row.id);
  const proposed = indexed(list(proposals, row => {
    const { id, baseRevision, revision, proposedScope } = object(row, 'id', 'baseRevision', 'revision', 'proposedScope');
    check(current.get(id)?.revision === token(baseRevision) && baseRevision !== token(revision));
    return { id, revision, proposedScope: scope(proposedScope) };
  }), row => row.id);
  return [...current.values()].map(({ id, owner, ...previous }) => {
    const proposal = proposed.get(id);
    const signature = item => JSON.stringify([item.use, [...item.groups].sort(), item.controls
      .map(link => JSON.stringify(link)).sort()]);
    const changed = proposal && signature(proposal.proposedScope) !== signature(previous.assessedScope);
    return { id, owner, previous, proposal: proposal ?? null, status: changed ? 'reopened' : 'unchanged',
      requiredDecision: changed ? { owner, revision: proposal.revision, status: 'pending' } : null };
  });
}

const materialKinds = ['consent', 'recruitment', 'notice'];
const clauseValues = {
  withdrawal: value => token(value),
  risk: value => oneOf(value, ['minor', 'moderate', 'substantial']),
  processor: value => token(value),
  retention: value => { check(Number.isSafeInteger(value) && value >= 1 && value <= 36500); return value; },
  age: value => {
    check(Array.isArray(value) && value.length === 2 && [...value].every(x => Number.isInteger(x) && x >= 0 && x <= 120) && value[0] <= value[1]);
    return [...value];
  },
  benefit: value => oneOf(value, ['none-promised', 'possible', 'implied', 'guaranteed']),
  recruiter: value => oneOf(value, ['independent', 'grader', 'supervisor']),
};

export function reviewEthicsPacket(input) {
  const { protocol, materials, requiredForms, institutional, previousCompleteness, approvalStatus, checkedOn } = object(input,
    'protocol', 'materials', 'requiredForms', 'institutional', 'previousCompleteness', 'approvalStatus', 'checkedOn');
  const now = day(checkedOn);
  oneOf(approvalStatus, ['absent', 'pending', 'recorded-approved', 'recorded-exempt']);
  const { revision, sections, clauses } = object(protocol, 'revision', 'sections', 'clauses');
  token(revision);
  object(sections, 'dataFlow', 'burden', 'analysis');
  const draftSections = Object.fromEntries(Object.entries(sections).map(([name, section]) => {
    const { summary, source } = object(section, 'summary', 'source');
    const ref = locator(source);
    check(ref.revision === revision);
    return [name, { summary: text(summary), source: ref }];
  }));
  object(institutional, 'retentionRule', 'review');
  const retentionRule = institutional.retentionRule === null ? null : (() => {
    const { days, source } = object(institutional.retentionRule, 'days', 'source');
    return { days: clauseValues.retention(days), source: locator(source) };
  })();
  const requirements = indexed(list(clauses, row => {
    const { kind, material, value, source } = object(row, 'kind', 'material', 'value', 'source');
    check(Object.hasOwn(clauseValues, kind));
    const ref = locator(source);
    check(ref.revision === revision);
    return { kind, material: oneOf(material, materialKinds), value: clauseValues[kind](value), source: ref };
  }), row => row.source.clause);
  const docs = indexed(list(materials, row => {
    const { kind, form, statements, source } = object(row, 'kind', 'form', 'statements', 'source');
    const ref = locator(source);
    return { kind: oneOf(kind, materialKinds), form: maybeToken(form), source: ref,
      statements: indexed(list(statements, statement => {
        const { clause, value, source } = object(statement, 'clause', 'value', 'source');
        const required = requirements.get(clause);
        check(required && required.material === kind);
        const at = locator(source);
        check(at.document === ref.document && at.revision === ref.revision);
        return { clause, value: clauseValues[required.kind](value), source: at };
      }), statement => statement.clause) };
  }), row => row.kind);
  const findings = [];
  const links = [];
  const forms = indexed(list(requiredForms, row => {
    const { kind, revision, source } = object(row, 'kind', 'revision', 'source');
    const ref = locator(source);
    check(ref.revision === revision);
    return { kind: oneOf(kind, materialKinds), revision: token(revision), source: ref };
  }), row => row.kind);
  for (const form of forms.values()) {
    const doc = docs.get(form.kind);
    if (!doc) findings.push({ code: 'missing-attachment', material: form.kind, expected: form.source });
    else if (doc.form !== form.revision) findings.push({ code: 'stale-form', material: form.kind,
      expected: form.source, observed: doc.source, suppliedFormRevision: doc.form });
  }
  const prior = previousCompleteness === null ? null : (() => {
    const { protocolRevision, source } = object(previousCompleteness, 'protocolRevision', 'source');
    return { protocolRevision: token(protocolRevision), source: locator(source) };
  })();
  const invalidated = prior !== null && prior.protocolRevision !== revision;
  if (invalidated) findings.push({ code: 'protocol-revision-changed', previous: prior, currentRevision: revision });
  for (const requirement of requirements.values()) {
    const { kind, material, value, source } = requirement;
    const doc = docs.get(material);
    const statement = doc?.statements.get(source.clause);
    const expected = kind === 'retention' && retentionRule ? retentionRule.source : source;
    const requiredValue = kind === 'retention' && retentionRule ? retentionRule.days : value;
    const trace = { material, kind, protocol: source, expected, observed: statement?.source ?? doc?.source ?? null };
    if (statement) links.push(trace);
    if (!statement) findings.push({ ...trace, code: 'missing-provision', requiredValue });
    else {
      if (JSON.stringify(requiredValue) !== JSON.stringify(statement.value)) {
        const widened = kind === 'age' && (statement.value[0] < requiredValue[0] || statement.value[1] > requiredValue[1]);
        findings.push({ ...trace, code: widened ? 'widened-eligibility' : 'provision-mismatch',
          requiredValue, observedValue: statement.value });
      }
      if (kind === 'benefit' && ['implied', 'guaranteed'].includes(statement.value)) {
        findings.push({ ...trace, code: 'implied-benefit' });
      }
    }
    if (kind === 'recruiter' && [value, statement?.value].some(role => ['grader', 'supervisor'].includes(role))) {
      findings.push({ ...trace, code: 'undue-influence' });
    }
  }
  if (!retentionRule) findings.push({ code: 'local-retention-rule-missing', status: 'pending-institutional-review' });
  if (institutional.review !== null) {
    const { dueOn, owner, source } = object(institutional.review, 'dueOn', 'owner', 'source');
    const daysLeft = (day(dueOn) - now) / 86400000;
    const renewal = { dueOn, owner: token(owner), source: locator(source), status: 'pending-institutional-review' };
    if (daysLeft <= 30) findings.push({ code: daysLeft < 0 ? 'review-overdue' : 'review-approaching', ...renewal });
  }
  return { revision, approvalStatus, draftSections, links, findings,
    completeness: invalidated ? 'invalidated' : findings.length ? 'needs-revision' : 'no-configured-gaps-found',
    draft: findings.length ? 'not-ready-unchanged' : 'draft-for-institutional-review',
    collection: 'blocked-pending-authorized-review', publication: 'internal-only' };
}

export function reviewSafetyNarrative(input) {
  const { caseId, onset, seriousness, attributions } = object(input, 'caseId', 'onset', 'seriousness', 'attributions');
  const knownOnset = onset === null ? null : locator(onset);
  const { classification, source } = object(seriousness, 'classification', 'source');
  const reports = list(attributions, row => {
    const { claim, source } = object(row, 'claim', 'source');
    return { claim: token(claim), source: locator(source) };
  });
  indexed(reports, row => JSON.stringify(row.source));
  const conflict = new Set(reports.map(row => row.claim)).size > 1;
  return { caseId: token(caseId), onset: { status: knownOnset ? 'source-referenced' : 'unknown', source: knownOnset },
    seriousness: { reportedClassification: token(classification), source: locator(source) },
    causality: { status: conflict ? 'conflicting-attributions' : 'not-adjudicated', reports },
    signOff: 'blocked-pending-qualified-review' };
}

export function reviewPrivacyHandoffs(input) {
  const { checkedOn, routes, items } = object(input, 'checkedOn', 'routes', 'items');
  const now = day(checkedOn);
  object(routes, 'rights', 'linkage', 'processor');
  for (const owner of Object.values(routes)) token(owner);
  const queued = indexed(list(items, row => {
    const { id, kind, state, dueOn, residualRisk, evidence } = object(row,
      'id', 'kind', 'state', 'dueOn', 'residualRisk', 'evidence');
    const states = { rights: ['unverified', 'unresolved'], linkage: ['proposed', 'high-risk'], processor: ['exception-uncertain'] };
    check(Object.hasOwn(states, kind));
    oneOf(state, states[kind]);
    const sources = list(evidence, locator);
    check(sources.length);
    return { id: token(id), kind, state, owner: routes[kind], dueOn, overdue: day(dueOn) < now,
      residualRisk: token(residualRisk), evidence: sources, escalation: 'open', decision: 'pending-institutional-review' };
  }), row => row.id);
  return { handoffs: [...queued.values()], deletionPerformed: false, linkagePerformed: false };
}

export function reviewSyntheticEnvelope(envelope) {
  const { version, kind, input } = object(envelope, 'version', 'kind', 'input');
  const reviewers = {
    'sensitive-note': reviewSensitiveNote, 'safety-sheets': reviewSafetySheets, 'impact-register': reviewImpactRegister,
    'ethics-packet': reviewEthicsPacket, 'safety-narrative': reviewSafetyNarrative, 'privacy-handoffs': reviewPrivacyHandoffs,
  };
  check(version === 1 && Object.hasOwn(reviewers, kind));
  return { version, kind, evidenceScope: 'fictional-review-only', receipt: reviewers[kind](input) };
}

async function main() {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      check(size <= 65536);
      chunks.push(chunk);
    }
    // Canonical JSON gives this narrow local interface an unambiguous duplicate-key policy.
    const body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
    const value = JSON.parse(body);
    const canonical = JSON.stringify(value);
    check(body === canonical || body === `${canonical}\n` || body === `${canonical}\r\n`);
    process.stdout.write(`${JSON.stringify(reviewSyntheticEnvelope(value))}\n`);
  } catch {
    process.stderr.write('Invalid synthetic review input.\n');
    process.exitCode = 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
