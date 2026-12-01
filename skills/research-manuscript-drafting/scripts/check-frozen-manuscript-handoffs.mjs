import { createHash } from 'node:crypto';

export const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');

function pinnedText({ text, sha256 }) {
  if (typeof text !== 'string' || digest(text) !== sha256) throw new Error('Snapshot digest mismatch');
  return text;
}

function indexById(rows) {
  const index = new Map(rows.map(row => [row.id, row]));
  if (index.size !== rows.length || rows.some(row => !row.id)) throw new Error('Missing or duplicate ID');
  return index;
}

export function checkAbstract({ draft, venue, results, slots }) {
  const text = pinnedText(draft);
  const ledger = indexById(JSON.parse(pinnedText(results)));
  const lines = text.split(/\r?\n/);
  const words = text.match(/\S+/gu)?.length ?? 0;
  const headings = lines.flatMap(line => /^([A-Z][a-z]*):(?:\s|$)/u.exec(line)?.slice(1) ?? []);
  const findings = [];
  if (words > venue.cap) findings.push({ code: 'word-overflow', words, cap: venue.cap, source: venue.locator });
  for (const heading of venue.headings) {
    if (!headings.includes(heading)) findings.push({ code: 'missing-heading', heading, source: venue.locator });
  }
  if (venue.headings.length === 0 && headings.length > 0) findings.push({ code: 'unexpected-headings', source: venue.locator });
  if (venue.headings.length && headings.filter(h => venue.headings.includes(h)).join('|') !==
      venue.headings.filter(h => headings.includes(h)).join('|')) {
    findings.push({ code: 'heading-order-or-repeat', source: venue.locator });
  }

  for (const { line, quote, expected, reported, strength } of slots) {
    const claim = lines[line - 1];
    const want = ledger.get(expected);
    const got = ledger.get(reported);
    if (!want || !got || !quote || !claim?.includes(quote) || !quote.includes(got.estimate)) {
      throw new Error('Result annotation does not match pinned inputs');
    }
    const evidence = { line, quote, source: want.locator, observedSource: got.locator };
    if (want.role !== got.role) findings.push({ code: 'endpoint-role-swap', ...evidence });
    if (want.subgroup !== got.subgroup) findings.push({ code: 'wrong-subgroup', ...evidence });
    if (want.id === got.id && want.role === 'primary' && want.interval && !quote.includes(want.interval)) {
      findings.push({ code: 'missing-primary-interval', ...evidence, interval: want.interval });
    }
    if (got.role === 'secondary' && strength === 'conclusive' && got.strength === 'inconclusive') {
      findings.push({ code: 'secondary-overstatement', ...evidence, source: got.locator });
    }
  }
  return { draftSha256: draft.sha256, resultsSha256: results.sha256, words, headings, findings };
}

const reviewRoles = {
  systematic: { sections: ['eligibility', 'appraised-synthesis'], tableRole: 'effect-and-appraisal' },
  scoping: { sections: ['scope', 'evidence-map'], tableRole: 'concept-and-coverage' },
};

export function buildReview({ snapshot, type, priorTable }) {
  const pkg = JSON.parse(pinnedText(snapshot));
  if (!Object.hasOwn(reviewRoles, type)) throw new Error('Unknown review type');
  const { sections: roles, tableRole } = reviewRoles[type];
  const studies = [...indexById(pkg.includedStudies).values()];
  const includedCount = studies.length;
  const sections = roles.map(role => {
    const row = pkg.reporting[role];
    if (!row?.field || !row.locator || !row.text?.trim()) throw new Error(`Missing reporting record: ${role}`);
    return { role, text: row.text, reportingField: row.field, source: row.locator };
  });
  const narrative = { includedCount, text: `Included ${includedCount} studies.`, source: pkg.countLocator, sections };
  const rows = studies.map(({ id, effect, appraisal, concept, coverage, locator }) => type === 'systematic'
    ? { id, effect, appraisal, source: locator } : { id, concept, coverage, source: locator });
  const table = { role: tableRole, includedCount: rows.length, rows };
  const findings = [];
  if (priorTable && (priorTable.includedCount !== includedCount || priorTable.rows.length !== includedCount)) {
    findings.push({ code: 'review-count-mismatch', narrativeCount: includedCount, tableCount: priorTable.includedCount,
      rowCount: priorTable.rows.length, narrativeSource: pkg.countLocator, tableSource: priorTable.locator });
  }
  const seen = new Map();
  for (const { role, text, source, reportingField } of sections) {
    const key = text.trim().replace(/\s+/gu, ' ');
    if (seen.has(key)) findings.push({ code: 'repeated-narrative', firstRole: seen.get(key), role, source, reportingField });
    else seen.set(key, role);
  }
  return { snapshotSha256: snapshot.sha256, narrative, table, findings, status: findings.length ? 'not-ready' : 'no-recorded-issue' };
}

export function checkIntroduction(snapshot) {
  const { paragraphs, gap, objective, narrowerScope, scopes, priorWork, results, abstract, contributions, citations } =
    JSON.parse(pinnedText(snapshot));
  const scopeIndex = indexById(scopes);
  const priorIndex = indexById(priorWork);
  const resultIndex = indexById(results.rows);
  const contributionIndex = indexById(contributions);
  const abstractIndex = indexById(abstract.claims);
  const findParagraph = ({ paragraph, quote }) => {
    if (!quote || !paragraphs[paragraph - 1]?.includes(quote)) throw new Error('Introduction annotation does not match pinned paragraph');
    return `Introduction / paragraph ${paragraph}`;
  };
  for (const row of abstractIndex.values()) {
    if (!contributionIndex.has(row.id) || !row.quote || !abstract.text.includes(row.quote)) {
      throw new Error('Abstract annotation does not match pinned text or contribution');
    }
  }
  const gapSource = findParagraph(gap);
  const objectiveSource = findParagraph(objective);
  const findings = [];
  const neighbors = [...priorIndex.values()].filter(row => row.topic === gap.topic);
  const covered = neighbors.filter(row => gap.scope === 'all' || row.scope === gap.scope);
  let proposedAlignment = null;
  if (covered.length) {
    findings.push({ code: 'gap-contradicted', source: gapSource, quote: gap.quote, against: covered.map(row => row.locator) });
    const candidate = scopeIndex.get(narrowerScope);
    if (gap.scope === 'all' && candidate?.id !== 'all' && candidate?.topic === gap.topic &&
        !neighbors.some(row => row.scope === candidate.id || row.scope === 'all')) {
      proposedAlignment = { scope: candidate.id, gap: candidate.gap, objective: candidate.question,
        objectiveSource, basis: candidate.locator };
      if (objective.scope !== candidate.id) findings.push({ code: 'objective-realignment-needed', source: objectiveSource,
        observedScope: objective.scope, proposedScope: candidate.id });
    }
  }
  for (const item of contributions) {
    const source = findParagraph(item);
    const result = resultIndex.get(item.experiment);
    const details = { id: item.id, source, quote: item.quote };
    if (result && result.scope !== item.scope) throw new Error('Mapped experiment has different scope');
    if (!result) findings.push({ code: 'missing-mapped-result', ...details, evidence: results.locator, expected: item.experiment });
    else if (item.strength === 'proven' && result.status === 'planned') {
      findings.push({ code: 'proven-from-plan', ...details, evidence: result.locator });
    } else if (result.status === 'completed' && result.outcome !== item.outcome) {
      findings.push({ code: 'results-contradiction', ...details, evidence: result.locator, observedOutcome: result.outcome });
    }
    if (!abstractIndex.has(item.id)) findings.push({ code: 'abstract-omission', ...details, evidence: abstract.locator });
  }
  const referenceCrosswalk = citations.map(citation => {
    const source = findParagraph(citation);
    const row = priorIndex.get(citation.reference);
    if (!row?.assertion || citation.quote !== row.assertion || !row.support) throw new Error('Unmapped prior-work assertion');
    return { reference: row.id, source, assertion: row.assertion, evidence: row.locator, support: row.support };
  });
  return { snapshotSha256: snapshot.sha256, proposedAlignment, referenceCrosswalk, findings };
}
