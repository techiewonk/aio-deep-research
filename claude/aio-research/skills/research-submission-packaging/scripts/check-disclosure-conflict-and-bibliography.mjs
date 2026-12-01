import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const digest = text => createHash('sha256').update(text).digest('hex');

// All records in this module describe the same fictional atlas manuscript.
const policy = revision => ({ venue: 'Fictional Lantern Index', revision,
  disclose: ['figure', 'editing', 'idea-generation'],
  figureHistoryRecord: revision === 'lantern-r4' ? 'component-level' : 'figure-level' });
const candidate = digest('Lantern index candidate 2');
const figure = { activity: 'figure', span: 'figures/lantern.txt:1', reviewer: 'figure reader', disposition: 'recorded' };
const editIntro = { activity: 'editing', span: 'intro.tex:2:1-19', reviewer: 'voice reader', disposition: 'recorded' };
const editAppendix = { activity: 'editing', span: 'appendix.tex:2:1-21', reviewer: 'claims reader', disposition: 'changes-requested' };
const idea = { activity: 'idea-generation', span: 'intro.tex:3:1-18', reviewer: 'methods reader', disposition: 'author-decision-unverified' };

function disclosure(uses, declaration) {
  const venuePolicy = policy('lantern-r3');
  const records = uses.filter(use => venuePolicy.disclose.includes(use.activity)).map(use => ({
    ...use, candidate, policyRevision: venuePolicy.revision,
  }));
  const sameScope = (a, b) => a.activity === b.activity && a.span === b.span;
  const accountable = use => Boolean(use.reviewer && use.disposition);
  const unsupported = declaration.filter(claim => !records.some(use => sameScope(use, claim) && accountable(use)));
  return {
    candidate, policy: venuePolicy, records,
    omitted: records.filter(use => !declaration.some(claim => sameScope(use, claim)))
      .map(({ activity, span }) => ({ activity, span })),
    unsupported, claimBlockers: unsupported.map(claim => ({ ...claim, reason: 'no-accountable-record' })),
    pendingScopes: records.filter(use => !declaration.some(claim => sameScope(use, claim)) ||
      !accountable(use) || use.disposition !== 'recorded').map(({ span, reviewer }) => ({ span, reviewer })),
    status: 'pending-scoped-human-review',
  };
}

const figures = [
  { id: 'lantern', bytes: 'Fictional lantern diagram', history: 'declared-original' },
  { id: 'shelf', bytes: 'Fictional shelf diagram', history: 'uncertain', recheckOn: '2031-05-08' },
];
const checklistDigest = revision => digest(JSON.stringify(policy(revision)));
function figureReview(revision, retainedChecklistSha256) {
  const checklist = policy(revision);
  const checklistSha256 = digest(JSON.stringify(checklist));
  return {
    revision, checklist, checklistSha256, retainedChecklistSha256,
    figures: figures.map(({ bytes, id, history, recheckOn }) => ({ id, sha256: digest(bytes), history,
      ...(recheckOn ? { recheckOn } : {}),
      review: checklistSha256 !== retainedChecklistSha256 ? 'reopened-checklist-changed' :
        history === 'uncertain' ? 'pending-history-recheck' : 'recorded',
    })),
  };
}

const authors = [{ id: 'author:cedar', name: 'Cedar Vell', affiliation: 'Lantern Archive', from: 2023, to: 2025 }];
const reviewerCandidates = [
  { id: 'reviewer:cedar', name: 'Cedar Vell', evidence: 'roster.txt:2' },
  { id: 'reviewer:opal', name: 'Opal Fen', affiliation: 'Lantern Archive', from: 2024, to: 2026, evidence: 'roster.txt:3' },
  { id: 'reviewer:rowan', name: 'Rowan Fen', evidence: 'roster.txt:4' },
];
const byline = { ids: ['author:cedar', 'reviewer:rowan'], evidence: 'held-byline.txt:2', year: 2022 };
function conflicts() {
  return authors.flatMap(author => reviewerCandidates.map(reviewer => {
    const from = Math.max(author.from, reviewer.from);
    const to = Math.min(author.to, reviewer.to);
    const tie = [author.id, reviewer.id].every(id => byline.ids.includes(id)) ?
      { kind: 'evidenced-coauthorship', year: byline.year, evidence: byline.evidence } :
      author.affiliation === reviewer.affiliation && from <= to ?
        { kind: 'evidenced-affiliation-overlap', from, to, evidence: reviewer.evidence } :
        author.name === reviewer.name ? { kind: 'ambiguous-homonym', evidence: reviewer.evidence } :
          { kind: 'no-tie-in-held-records' };
    return { authorId: author.id, candidateId: reviewer.id, ...tie, disposition: 'pending-human' };
  }));
}

const priorFinding = { id: 'I-LANTERN-01', candidate: digest('Lantern index candidate 1'),
  at: 'results.tex:4', issue: 'Missing count denominator' };
const comparisonRows = [
  { at: 'table.txt:2', reported: 17, exhibit: 17 },
  { at: 'annex.txt:3', reported: 9, exhibit: null },
];
function integrity(closure) {
  // The new report contains only comparisons, not the prior finding.
  const coverage = comparisonRows.map(row => ({ ...row, result: row.exhibit === null ? 'unavailable' :
    row.reported === row.exhibit ? 'matching' : 'mismatch' }));
  const closed = closure?.candidate === candidate && closure?.findingId === priorFinding.id &&
    closure?.at === priorFinding.at && closure.exhibit === 'Held recount: 17 of 20';
  const blockers = coverage.filter(row => row.result !== 'matching').map(({ at, result }) => ({ at, kind: result }));
  if (!closed) blockers.push({ kind: 'prior-finding-open', id: priorFinding.id, at: priorFinding.at });
  return { candidate, coverage, coverageStatus: coverage.some(row => row.result === 'unavailable') ? 'incomplete' : 'complete',
    priorFinding, closure: closure ?? null, findingStatus: closed ? 'reconciled-in-fixture' : 'open', blockers };
}

export function firstFragment() {
  const pin = checklistDigest('lantern-r3');
  const exact = { candidate, findingId: priorFinding.id, at: priorFinding.at, exhibit: 'Held recount: 17 of 20' };
  return {
    figureOnly: disclosure([figure, editIntro, editAppendix], [figure]),
    figureReviews: { current: figureReview('lantern-r3', pin), revised: figureReview('lantern-r4', pin) },
    conflicts: conflicts(),
    integrity: { omitted: integrity(), stale: integrity({ ...exact, candidate: priorFinding.candidate }),
      unnamed: integrity({ ...exact, findingId: null }), exact: integrity(exact) },
  };
}

const sharedFiles = {
  'main.tex': '\\input{intro.tex}\n\\input{appendix.tex}\n% \\input{draft.tex}\n',
  'intro.tex': 'See \\cite{lantern}.\nCounted shelf cards\nSort by shelf mark\n',
  'appendix.tex': 'Compare the notes.\nList the index labels\n',
  'draft.tex': '\\cite{draftonly}\n',
  'cards.bib': '@misc{lantern, title={Lantern Cards}}\n@misc{shelf, title={Shelf Cards}}\n' +
    '@misc{damaged, title={Damaged Cards}\n',
};
const bibliographyFixture = Object.freeze({ ...sharedFiles,
  'intro.tex': sharedFiles['intro.tex'].replace('\\cite{lantern}', '\\cite{lanter}'),
  'appendix.tex': sharedFiles['appendix.tex'].replace('Compare the notes.', 'Compare \\cite{shelf}.'),
});
const appendixFixture = Object.freeze({ ...sharedFiles,
  'appendix.tex': sharedFiles['appendix.tex'].replace('Compare the notes.', 'Compare \\cite{shelff}.'),
});

// Literal fixture grammar only: full-line includes, simple cites, and one-line title-only @misc rows.
function bibliographyAudit(files) {
  const pins = () => Object.fromEntries(Object.entries(files).map(([file, text]) => [file, digest(text)]));
  const before = pins();
  const at = (file, i, offset) => ({ file, line: i + 1, column: offset + 1 });
  const active = new Set();
  const citations = [];
  function visit(file) {
    if (!Object.hasOwn(files, file)) throw new Error(`Missing held include: ${file}`);
    if (active.has(file)) return;
    active.add(file);
    files[file].split('\n').forEach((raw, i) => {
      const text = raw.split('%')[0];
      const include = /^\\input\{([a-z]+\.tex)\}$/.exec(text);
      if (include) visit(include[1]);
      for (const match of text.matchAll(/(?<=\\cite\{)[a-z]+(?=\})/g)) {
        citations.push({ key: match[0], at: at(file, i, match.index) });
      }
    });
  }
  visit('main.tex');
  const entries = new Map();
  const findings = [];
  const bib = 'cards.bib';
  files[bib].split('\n').forEach((row, i) => {
    if (!row) return;
    const key = /^@misc\{([a-z]+)/.exec(row)?.[1];
    const parsed = /^@misc\{([a-z]+), title=\{[^{}]+\}\}$/.exec(row);
    if (!parsed) findings.push({ kind: 'malformed-entry', key: key ?? null, at: at(bib, i, 0) });
    else entries.set(key, at(bib, i, row.indexOf('{') + 1));
  });
  for (const citation of citations) {
    if (entries.has(citation.key)) continue;
    findings.push({ kind: 'missing', ...citation });
    for (const [key, entryAt] of entries) {
      // The two held typos are insertions/deletions. No ranking or replacement.
      const [longer, shorter] = key.length > citation.key.length ? [key, citation.key] : [citation.key, key];
      if (longer.length === shorter.length + 1 &&
          [...longer].some((_, i) => longer.slice(0, i) + longer.slice(i + 1) === shorter)) {
        findings.push({ kind: 'near-match', ...citation, suggestion: { key, at: entryAt } });
      }
    }
  }
  for (const [key, entryAt] of entries) {
    if (!citations.some(citation => citation.key === key)) findings.push({ kind: 'unused', key, at: entryAt });
  }
  return { active: [...active], citations, findings, before, after: pins() };
}

export function secondFragment() {
  const unsupported = { activity: 'editing', span: 'results.tex:4:1-8' };
  const authorizedUses = [editIntro, idea].map(use => ({ ...use, scopeAuthorization: 'declared-in-fixture' }));
  return {
    bibliography: bibliographyAudit(bibliographyFixture),
    appendix: bibliographyAudit(appendixFixture),
    twoEdits: disclosure([figure, editIntro, editAppendix], [figure, editIntro, unsupported]),
    twoEditsFigureOnly: disclosure([figure, editIntro, editAppendix], [figure]),
    editingAndIdea: disclosure([figure, ...authorizedUses], [figure, editIntro, idea]),
    editingAndIdeaFigureOnly: disclosure([figure, ...authorizedUses], [figure]),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify({ first: firstFragment(), second: secondFragment() }, null, 2));
}
