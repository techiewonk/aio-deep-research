// Local record operations. Callers supply reviewed data; this does not read papers or collect judgments.
export function locate(source, revision, { section, line, quote }) {
  if (!quote || !Number.isInteger(line) || line < 1 ||
      !Object.hasOwn(source, revision) || !Object.hasOwn(source[revision], section) ||
      source[revision][section][line - 1] !== quote) {
    throw new Error(`Unchecked passage: ${revision}:${section}:${line}`);
  }
  return { revision, section, line, quote };
}

export function paperProfile(source, revision, mode, checkedSections, entries) {
  if (!['rapid', 'deep'].includes(mode) || !Object.hasOwn(source, revision) ||
      checkedSections.some(section => !Object.hasOwn(source[revision], section) ||
        (mode === 'rapid' && section !== 'abstract'))) {
    throw new Error('Invalid reading scope');
  }
  const fields = entries.map(({ section, revision: entryRevision, dependsOn = [], line, quote, ...entry }) => {
    if (entryRevision !== undefined && entryRevision !== revision) throw new Error('Wrong profile revision');
    const unchecked = [...new Set([section, ...dependsOn])].filter(s => !checkedSections.includes(s));
    if (unchecked.length) return { id: entry.id, status: 'unknown', unchecked };
    if (entryRevision !== revision) throw new Error('Located profile fields require an exact revision');
    return { ...entry, status: 'located', locator: locate(source, revision, { section, line, quote }) };
  });
  return { revision, mode, checkedSections: [...checkedSections], fields,
    fullMethodsClaim: mode === 'deep' && checkedSections.includes('methods') &&
      fields.some(row => row.kind === 'methods' && row.status === 'located') &&
      !fields.some((row, index) => entries[index].kind === 'methods' && row.status !== 'located') ? 'review-applicability' : 'blocked' };
}

export function teachingBrief(source, revision, statements, derivation, experimentMap, proposedChecks) {
  const tags = { author: '作者陈述', external: '外部证据', inference: '推论', conjecture: '猜测' };
  const anchor = ({ revision: rev, ...span }) => locate(source, rev, span);
  const claims = statements.map(({ kind, text, passage }) => {
    if (!Object.hasOwn(tags, kind) || !text ||
        (!passage && kind !== 'conjecture') ||
        (kind === 'author' && passage.revision !== revision) ||
        (kind === 'external' && passage.revision === revision)) throw new Error('Invalid attribution');
    return { kind, tag: tags[kind], text, ...(passage ? { locator: anchor(passage) } : {}) };
  });
  const { treatment, comparison, passage } = derivation;
  if (passage.revision !== revision || ![treatment, comparison].every(Number.isFinite)) throw new Error('Invalid worked inputs');
  return { language: 'zh', revision, claims,
    workedExample: { tag: tags.inference, locator: anchor(passage), equation: `${treatment} − ${comparison} = ${treatment - comparison}` },
    experimentMap: experimentMap.map(({ question, passage }) => ({ question, locator: anchor(passage) })),
    proposedChecks: proposedChecks.map(text => ({ text, status: '未执行' })) };
}

export function appraisalCoverage(included, assessments) {
  const keys = new Set(included);
  if (keys.size !== included.length) throw new Error('Duplicate included revision');
  const byRevision = new Map();
  for (const row of assessments) {
    if (!keys.has(row.revision) || byRevision.has(row.revision) ||
        !['low', 'high', 'unclear'].includes(row.judgment) || row.locator?.revision !== row.revision) {
      throw new Error('Invalid appraisal row');
    }
    byRevision.set(row.revision, row);
  }
  return included.map(revision => byRevision.get(revision) ?? { revision, judgment: 'missing-assessment' });
}

export function methodGaps(observations, remedies) {
  const gaps = new Map();
  for (const { issueKey, study, locator } of observations) {
    const studies = gaps.get(issueKey) ?? new Map();
    const locators = studies.get(study) ?? [];
    if (!locators.some(l => l.revision === locator.revision && l.section === locator.section && l.line === locator.line)) locators.push(locator);
    studies.set(study, locators);
    gaps.set(issueKey, studies);
  }
  const rank = r => r.feasible && r.kind === 'validation' ? 0 : r.feasible && r.kind !== 'cosmetic' ? 1 : r.feasible ? 2 : 3;
  return [...gaps].map(([issueKey, studies]) => ({ issueKey, studyCount: studies.size,
    evidence: [...studies].map(([study, locators]) => ({ study, locators })),
    remedies: remedies.filter(r => r.issueKey === issueKey).sort((a, b) => rank(a) - rank(b)) }));
}

export function judgmentRounds(quorum, rounds) {
  if (!Number.isInteger(quorum) || quorum < 1) throw new Error('Invalid quorum');
  const history = [];
  const dissentHistory = [];
  let previous = new Set();
  for (const { id, seals, revealAt, earlyAccess } of rounds) {
    if (!Number.isFinite(revealAt) || earlyAccess.some(event => !Number.isFinite(event.at))) {
      throw new Error('Missing round timing');
    }
    const present = new Set(seals.map(s => s.rater));
    if (present.size !== seals.length || seals.some(s => !['support', 'dissent', 'abstain'].includes(s.vote))) {
      throw new Error('Invalid ballots');
    }
    const votes = seals.filter(s => Number.isFinite(s.sealedAt) && s.sealedAt < revealAt);
    const independenceFailed = earlyAccess.some(event => event.at < revealAt) || votes.length !== seals.length;
    const eligibleCount = votes.filter(s => s.vote !== 'abstain').length;
    const quorumFailed = eligibleCount < quorum;
    dissentHistory.push(...seals.filter(s => s.vote === 'dissent').map(s => ({ round: id, ...s })));
    const stopReasons = [independenceFailed && 'independence failure', quorumFailed && 'quorum failure'].filter(Boolean);
    history.push({ id, revealAt, seals, eligibleCount, independenceFailed, quorumFailed, stopReasons,
      abstentions: seals.filter(s => s.vote === 'abstain'), earlyAccess,
      absentPriorRaters: [...previous].filter(rater => !present.has(rater)) });
    previous = present;
  }
  return { history, dissentHistory, disposition: history.some(r => r.stopReasons.length) ? 'stopped' : 'no-failure-recorded' };
}

export function economicProfile(benefits, discounting) {
  if (discounting.status === 'not-applicable' && (discounting.timing !== 'same-accounting-instant' || !discounting.locator || !discounting.reason)) {
    throw new Error('N/A needs a located applicability rationale');
  }
  const groups = new Map();
  for (const { reviewedBenefitKey, locator } of benefits) {
    if (!reviewedBenefitKey || !locator) throw new Error('Benefit needs a reviewed identity and locator');
    groups.set(reviewedBenefitKey, [...(groups.get(reviewedBenefitKey) ?? []), locator]);
  }
  return { duplicates: [...groups].filter(([, locators]) => locators.length > 1).map(([key, locators]) => ({ key, locators })), discounting };
}
