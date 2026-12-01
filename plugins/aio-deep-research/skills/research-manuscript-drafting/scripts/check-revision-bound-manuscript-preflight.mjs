import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const nonblank = value => typeof value === 'string' && value.trim().length > 0;
const pin = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

// A literal line-oriented preflight, not a TeX parser, resolver or compiler.
export function templatePreflight(source, profile) {
  const findings = [];
  const classes = [];
  const figures = new Set(profile.figurePaths);
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    const match = /^\s*\\(documentclass|includegraphics)\{([^{}]+)\}\s*$/.exec(line);
    if (match) {
      const [, command, path] = match;
      if (command === 'documentclass') classes.push({ path, line: index + 1 });
      else if (!figures.has(path)) findings.push({ code: 'missing-figure', path, line: index + 1 });
    } else if (/^\s*\\(?:documentclass|includegraphics)\b/.test(line)) {
      findings.push({ code: 'unsupported-directive', line: index + 1 });
    }
  }
  if (classes.length !== 1) findings.push({ code: 'expected-one-class' });
  for (const { path, line } of classes) {
    if (path !== profile.className) findings.push({ code: 'stale-class', path, line });
  }
  return { sourceSha256: digest(source), findings, check: 'static-only', build: 'not-observed' };
}

// Each supplied section is a separately pinned H3 text value. This checks a
// deliberately small drafting convention, not arbitrary Markdown or entailment.
export function assembleSections(outline, sections) {
  const findings = [];
  const add = (id, code, owner, details = {}) => findings.push({ id, code, owner, ...details });
  const approved = new Map();
  for (const rule of outline) {
    if (approved.has(rule.id)) throw new TypeError(`duplicate outline ID: ${rule.id}`);
    if (!pin(rule.sha256)) throw new TypeError(`invalid section pin: ${rule.id}`);
    approved.set(rule.id, rule);
  }
  const supplied = new Map();
  for (const section of sections) {
    if (!approved.has(section.id)) add(section.id, 'unapproved-section', 'assembly');
    else if (supplied.has(section.id)) add(section.id, 'duplicate-section', 'assembly');
    else supplied.set(section.id, section);
  }
  const fragments = [];
  for (const rule of outline) {
    const section = supplied.get(rule.id);
    if (!section) {
      add(rule.id, 'missing-section', 'assembly');
      continue;
    }
    const { text } = section;
    const actualSha256 = digest(text);
    if (actualSha256 !== rule.sha256) add(rule.id, 'stale-section', 'assembly', { actualSha256 });
    const lines = text.split(/\r?\n/);
    if (!/^### \S/.test(lines[0])) add(rule.id, 'missing-h3', 'editing', { line: 1 });
    const output = [];
    const roles = new Set();
    const allowed = new Set(rule.allowedCitations);
    for (const [index, input] of lines.entries()) {
      const line = index + 1;
      // Tags describe disposition; do not interpret hidden text as evidence.
      if (input.startsWith('Internal table: ') ||
          (input.startsWith('Transition: ') && rule.includeTransition !== true)) continue;
      if (/\{\{[^}]*\}\}|\b(?:TODO|TBD)\b/.test(input)) {
        add(rule.id, 'template-residue', 'editing', { line });
      }
      const citations = [...input.matchAll(/\[@([\w-]+)\]/g)].map(match => match[1]);
      for (const key of new Set(citations)) {
        if (!allowed.has(key)) add(rule.id, 'citation-outside-scope', 'evidence', { line, key });
      }
      const role = /^(Comparison|Limitation|Transition): /.exec(input)?.[1];
      const content = role ? input.slice(role.length + 2) : input;
      if (role === 'Comparison' || role === 'Limitation') {
        if (roles.has(role)) add(rule.id, 'duplicate-role', 'editing', { line, role });
        roles.add(role);
        const inScopeCount = new Set(citations.filter(key => allowed.has(key))).size;
        if (!nonblank(content.replace(/\[@[\w-]+\]/g, '')) ||
            inScopeCount < (role === 'Comparison' ? 2 : 1)) {
          add(rule.id, 'evidence-gap', 'evidence', { line, role });
        }
      }
      output.push(content);
    }
    for (const role of ['Comparison', 'Limitation']) {
      if (!roles.has(role)) add(rule.id, 'evidence-gap', 'evidence', { role });
    }
    fragments.push(output.join('\n').trimEnd());
  }
  return { findings, draft: findings.length ? null : fragments.join('\n\n') + '\n' };
}

// Bounded, literal venue policy for aligned lines, not an equivalence checker.
export function reviewVenueEdit(source, candidate, brief) {
  const sourceSha256 = digest(source);
  const candidateSha256 = digest(candidate);
  const findings = [];
  const accepted = [];
  if (sourceSha256 !== brief.sourceSha256) {
    findings.push({ code: 'stale-venue-brief' });
    return { sourceSha256, candidateSha256, findings, accepted };
  }
  const beforeLines = source.split('\n');
  const afterLines = candidate.split('\n');
  if (beforeLines.length !== afterLines.length) {
    findings.push({ code: 'unaligned-lines' });
    return { sourceSha256, candidateSha256, findings, accepted };
  }
  for (const [index, before] of beforeLines.entries()) {
    const after = afterLines[index];
    if (before === after) continue;
    const locator = { sourceLine: index + 1, candidateLine: index + 1 };
    if (before.startsWith(brief.fillerPrefix) && after === before.slice(brief.fillerPrefix.length)) {
      accepted.push({ code: 'filler-deletion', ...locator });
      continue;
    }
    const start = findings.length;
    if (before.includes('associated with') && !after.includes('associated with') && /\bcaused\b/.test(after)) {
      findings.push({ code: 'association-to-cause', ...locator });
    }
    if (before.includes(brief.subgroupClause) && !after.includes(brief.subgroupClause)) {
      findings.push({ code: 'dropped-subgroup-limit', ...locator });
    }
    if (findings.length === start) findings.push({ code: 'unclassified-edit', ...locator });
  }
  return { sourceSha256, candidateSha256, findings, accepted };
}

function dated(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

// Trace supplied, pinned ledger entries. Never infer execution from the plan.
export function reviewMethods(planText, ledgerText, pins) {
  const planSha256 = digest(planText);
  const ledgerSha256 = digest(ledgerText);
  if (planSha256 !== pins.planSha256 || ledgerSha256 !== pins.ledgerSha256) {
    throw new TypeError('stale methods inputs');
  }
  const { databases } = JSON.parse(planText);
  const { searches, eligibilityChanges } = JSON.parse(ledgerText);
  const planned = new Set(databases);
  if (planned.size !== databases.length || databases.some(db => !/^[A-Za-z][A-Za-z0-9 -]*$/.test(db))) {
    throw new TypeError('invalid planned databases');
  }
  const logged = new Map();
  for (const [index, entry] of searches.entries()) {
    const { database, status, date } = entry;
    if (!planned.has(database) || logged.has(database) ||
        !(status === 'executed' && dated(date) || status === 'not-run' && date === null)) {
      throw new TypeError('invalid or repeated search record');
    }
    logged.set(database, { status, date, record: `/searches/${index}` });
  }
  const performed = [];
  const omissions = [];
  for (const [index, database] of databases.entries()) {
    const entry = logged.get(database);
    const planRecord = `/databases/${index}`;
    if (entry?.status === 'executed') performed.push({ database, planRecord, ...entry });
    else omissions.push({ database, planRecord, status: entry?.status ?? 'unrecorded', record: entry?.record ?? null });
  }
  const deviations = eligibilityChanges.map(({ date, before, after }, index) => {
    if (!dated(date) || !nonblank(before) || !nonblank(after) || before === after) {
      throw new TypeError('invalid eligibility change');
    }
    return { date, before, after, record: `/eligibilityChanges/${index}` };
  });
  return {
    planSha256, ledgerSha256, performed, omissions, deviations,
    searchProse: performed.map(({ database, date }) => `We searched ${database} on ${date}.`).join(' '),
  };
}
