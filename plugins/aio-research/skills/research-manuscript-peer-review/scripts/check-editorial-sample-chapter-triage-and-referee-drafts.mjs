import { createHash } from 'node:crypto';

const sha = text => createHash('sha256').update(text).digest('hex');
const requireThat = (ok, reason) => { if (!ok) throw new Error(reason); };
const text = value => typeof value === 'string' && value.trim().length > 0;
const unique = values => new Set(values).size === values.length;

// Consume only explicit initial-sample observations, in the declared order.
export function sampleEditorial({ items, sampleIds, majorThreshold, inspect }) {
  const byId = new Map(items.map(item => [item.id, item]));
  const types = [...new Set(items.map(item => item.type))];
  const selected = new Set(sampleIds);
  requireThat(items.every(item => text(item.id) && text(item.type)) && byId.size === items.length &&
    unique(sampleIds) && sampleIds.every(id => byId.has(id)) && types.length > 0 &&
    types.every(type => items.some(item => item.type === type && selected.has(item.id))) &&
    Number.isSafeInteger(majorThreshold) && majorThreshold > 0, 'Invalid stratified sample plan');
  const observations = new Map();
  let major = 0;
  let disposition = 'initial-sample-complete';
  for (const id of sampleIds) {
    const { severity, locator } = inspect(id);
    requireThat(['none', 'minor', 'major', 'critical'].includes(severity) &&
      (severity === 'none' || text(locator)), 'Invalid inspection observation');
    observations.set(id, { severity, locator: locator ?? null });
    if (severity === 'major') major++;
    if (severity === 'critical') { disposition = 'stopped-critical'; break; }
  }
  if (disposition !== 'stopped-critical' && major > majorThreshold) disposition = 'expand-review';
  return {
    disposition, majorThreshold, major, sampledIds: [...observations.keys()], plannedIds: [...sampleIds],
    coverage: types.map(type => {
      const ids = items.filter(item => item.type === type).map(item => item.id);
      return { type, reviewed: ids.filter(id => observations.has(id)).length, total: ids.length };
    }),
    items: items.map(({ id, type }) => ({ id, type, state: observations.has(id) ? 'reviewed' : 'unreviewed',
      observation: observations.get(id) ?? null })),
  };
}

// Deliberately narrow chapter-export grammar: each record is an anchored reviewed line.
function chapterObservations(chapters) {
  requireThat(chapters.length >= 2 && unique(chapters.map(row => row.id)), 'Invalid chapter set');
  return chapters.map(({ id, body }) => {
    requireThat(text(id) && text(body), 'Invalid chapter export');
    const lines = body.split('\n');
    const locate = prefix => {
      const matches = lines.flatMap((quote, i) => quote.startsWith(prefix) && text(quote.slice(prefix.length)) ?
        [{ chapter: id, sha256: sha(body), line: i + 1, quote, value: quote.slice(prefix.length).trim() }] : []);
      requireThat(matches.length === 1, `Expected one reviewed ${prefix} slot in ${id}`);
      return matches[0];
    };
    return { outcome: locate('Outcome: '), synthesis: locate('Synthesis: ') };
  });
}

export function chapterPacket(chapters, { recheck, priorDraftSha256 } = {}) {
  const draftSha256 = sha(JSON.stringify(chapters.map(({ id, body }) => [id, body])));
  const rows = chapterObservations(chapters);
  const findings = [];
  if (new Set(rows.map(row => row.outcome.value)).size > 1) {
    findings.push({ id: 'outcome-definition-conflict', state: 'open', locators: rows.map(row => row.outcome) });
  }
  for (const { synthesis } of rows.filter(row => row.synthesis.value === '[missing]')) {
    findings.push({ id: `missing-synthesis:${synthesis.chapter}`, state: 'open', locators: [synthesis] });
  }
  const checks = ['outcome-definition', 'chapter-synthesis'];
  const fresh = text(priorDraftSha256) && priorDraftSha256 !== draftSha256 && recheck?.draftSha256 === draftSha256 &&
    Array.isArray(recheck.checks) && checks.every(check => recheck.checks.includes(check));
  return { draftSha256, findings, recheck: fresh ? 'current-fixture-record' : 'required',
    state: findings.length || !fresh ? 'open' : 'local-checks-recorded' };
}

const pinLine = (draft, line, quote) => {
  requireThat(text(quote) && Number.isSafeInteger(line) && line > 0 && draft.split('\n')[line - 1] === quote,
    'Observation does not match the fixture draft');
  return { line, quote };
};

// Prioritize supplied review observations; do not infer defects or literature results from prose.
export function rapidTriage(draft, observations) {
  const rules = new Map([
    ['identification', { rank: 1, action: 'Address the confounded assignment or report the contrast as descriptive.' }],
    ['mechanism', { rank: 2, action: 'Supply direct evidence for the proposed mechanism or qualify it as conjecture.' }],
    ['measurement', { rank: 3, action: 'Resolve the material measurement ambiguity before interpreting the result.' }],
    ['precision', { rank: 4, action: 'Report design-aligned uncertainty or qualify the precision claim.' }],
  ]);
  const blockers = observations.filter(row => row.state === 'open-material' && rules.has(row.kind));
  requireThat(unique(blockers.map(row => row.kind)), 'Provide one prioritized observation per blocker kind');
  const actions = blockers.map(({ kind, line, quote }) => ({ kind, at: pinLine(draft, line, quote), ...rules.get(kind) }))
    .sort((a, b) => a.rank - b.rank).slice(0, 3);
  return { draftSha256: sha(draft), disposition: actions.length ? 'provisional-credibility-blocked' : 'no-blocker-in-supplied-observations',
    evidenceCutoff: 'supplied fixture draft and observations only', actions,
    scope: { novelty: 'out-of-scope', mechanics: 'out-of-scope', noveltySearch: 'unperformed', fullReview: 'unperformed' } };
}

// Local only: there is no external attachment parser, attribution or transmission path.
export function separateRefereeDrafts(invitation, readFixtureReview) {
  if (invitation?.scope !== 'fictional-local' || invitation.aiProcessingPermitted !== true) {
    return { status: 'blocked-before-attachment' };
  }
  const { draft, findings, editorDisclosure } = readFixtureReview();
  requireThat(text(draft) && text(editorDisclosure) && findings.length > 0 && unique(findings.map(row => row.id)),
    'Invalid fictional referee review');
  const publicFindings = findings.map(({ id, severity, line, quote, concern, remedy }) => {
    requireThat(text(id) && ['minor', 'major'].includes(severity) && text(concern) &&
      (remedy === undefined || text(remedy)), 'Invalid fictional finding');
    return { id, severity, at: pinLine(draft, line, quote), concern, ...(remedy === undefined ? {} : { remedy }) };
  });
  const majorIds = publicFindings.filter(row => row.severity === 'major').map(row => row.id);
  const draftSha256 = sha(draft);
  return { status: 'local-drafts-only', transmission: 'not-attempted',
    author: { kind: 'author-draft', draftSha256, findings: publicFindings },
    editor: { kind: 'confidential-editor-draft', draftSha256, disclosure: editorDisclosure,
      recommendation: { signed: false, proposed: majorIds.length ? 'request-revision' : 'request-clarification',
        findingIds: majorIds.length ? majorIds : publicFindings.map(row => row.id) } } };
}
