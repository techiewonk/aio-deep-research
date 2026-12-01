import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { priorityQueue, validatePriorityPilot, rankScreenedPool, reviewGeneratedLeads, compareRubrics,
  registryWorklist, metadataPrefilter, reportingBranches, snapshotSha256 }
  from '../../skills/research-study-screening/scripts/check-screening-worklists-and-provisional-reporting.mjs';
import { reconcileReporting } from '../../skills/research-study-screening/scripts/check-screening-and-reporting-receipts.mjs';

const sha = v => createHash('sha256').update(v).digest('hex');
const checker = fileURLToPath(new URL('../../skills/research-study-screening/scripts/check-search-handoff.mjs', import.meta.url));

function fictionalQueue() {
  const ledger = { protocolRevision: 'fold-v1', records: ['a', 'b', 'c', 'd'].map(id => ({ id, decision: 'pending', judgments: [] })) };
  ledger.records.push({ id: 'reviewed', decision: 'include', judgments: [
    { reviewerId: 'fictional-a', decision: 'include', reason: 'Meets toy scope.' },
    { reviewerId: 'fictional-b', decision: 'include', reason: 'Meets toy scope.' },
  ] });
  const scores = [9, 6, 3, 1].map((score, i) => ({ id: ledger.records[i].id, score, revision: 'toy-order-v1' }));
  return { ledger, scores };
}

test('assisted queue retains original rank and reason without changing recorded judgments or the pending tail', () => {
  const { ledger, scores } = fictionalQueue();
  const before = structuredClone(ledger);
  assert.deepEqual(priorityQueue(ledger, scores).queue.map(row => row.id), ['a', 'b', 'c', 'd']);
  const promoted = priorityQueue(ledger, scores, { id: 'c', declaredBy: 'fictional-reviewer', reason: 'Pilot a different toy topic.' });
  assert.deepEqual(promoted.rankChange, { id: 'c', previousRank: 3, newRank: 1,
    reason: 'Pilot a different toy topic.', declaredBy: 'fictional-reviewer' });
  assert.deepEqual(promoted.queue.map(row => [row.id, row.rank, row.originalRank, row.decision]),
    [['c', 1, 3, 'pending'], ['a', 2, 1, 'pending'], ['b', 3, 2, 'pending'], ['d', 4, 4, 'pending']]);
  assert.ok(promoted.queue.every(row => row.scoreRevision === 'toy-order-v1'));
  assert.deepEqual(ledger, before);
  assert.equal(promoted.ledgerSha256, snapshotSha256(before));
  assert.throws(() => priorityQueue(ledger, scores, { id: 'reviewed', declaredBy: 'fictional-reviewer', reason: 'Test not pending.' }), /lower-ranked pending/);
});

test('priority pilot is ordered without holdout labels and rejects stopping with a relevant unseen item', () => {
  const { ledger, scores } = fictionalQueue();
  const { queue } = priorityQueue(ledger, scores);
  assert.ok(queue.every(row => !Object.hasOwn(row, 'relevant') && row.decision === 'pending'));
  const heldOut = [{ id: 'a', relevant: true }, { id: 'b', relevant: false },
    { id: 'c', relevant: false }, { id: 'd', relevant: true }];
  assert.deepEqual(validatePriorityPilot(queue, 2, heldOut), {
    workload: { screened: 2, total: 4, fraction: 0.5 }, heldOutRecall: { found: 1, total: 2, fraction: 0.5 },
    relevantTailIds: ['d'], earlyStop: 'rejected-relevant-tail',
  });
  assert.equal(validatePriorityPilot(queue, 4, heldOut).earlyStop, 'not-authorized-by-pilot');
  assert.throws(() => validatePriorityPilot(queue, 2, heldOut.slice(0, 3)), /complete toy holdout/);
  assert.equal(queue.at(-1).decision, 'pending');
});

test('six screened records give a complete five-record pool and a stable core across a cutoff tie', () => {
  const rows = [['a', 'a', 'include', 9], ['a-copy', 'a', 'include', 9], ['b', 'b', 'include', 4],
    ['c', 'c', 'include', 4], ['d', 'd', 'pending', 10], ['e', 'e', 'exclude', 10]]
    .map(([id, exactKey, eligibility, priority]) => ({ id, exactKey, eligibility, priority }));
  const result = rankScreenedPool(rows, 2);
  assert.deepEqual(result.pool.map(row => row.id), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(result.pool[0].recordIds, ['a', 'a-copy']);
  assert.deepEqual(result.coreIds, ['a', 'b']);
  assert.match(result.rule, /priority-desc,id-asc/);
  assert.deepEqual(rankScreenedPool([...rows].reverse(), 2), result);
  const conflicted = structuredClone(rows);
  conflicted[1].eligibility = 'exclude';
  assert.throws(() => rankScreenedPool(conflicted, 2), /Conflicting metadata/);
});

test('generated leads dedupe by exact identity and require matching reviewed evidence for promotion', () => {
  const leads = [{ id: 'l1', exactKey: 'paper-folding' }, { id: 'l2', exactKey: 'paper-folding' }, { id: 'l3', exactKey: 'paper-folding-notes' }];
  const sources = [{ id: 'reviewed-report', exactKey: 'paper-folding', state: 'reviewed', revision: 'r1', locator: 'Fictional methods, section 1' },
    { id: 'unreviewed-report', exactKey: 'paper-folding-notes', state: 'pending' }];
  const promote = { exactKey: 'paper-folding', sourceId: 'reviewed-report' };
  assert.deepEqual(reviewGeneratedLeads(leads, sources, [promote]), [
    { exactKey: 'paper-folding', leadIds: ['l1', 'l2'], status: 'anchored-to-reviewed-source',
      evidence: { sourceId: 'reviewed-report', revision: 'r1', locator: 'Fictional methods, section 1' } },
    { exactKey: 'paper-folding-notes', leadIds: ['l3'], status: 'unverified', evidence: null },
  ]);
  for (const sourceId of ['reviewed-report', 'unreviewed-report']) {
    assert.throws(() => reviewGeneratedLeads(leads, sources, [{ exactKey: 'paper-folding-notes', sourceId }]), /matching reviewed source/);
  }
});

test('frozen rubric versions compare the same resolved cases and retain known ambiguity', () => {
  const reference = [{ id: 'a', label: 'include' }, { id: 'b', label: 'exclude' },
    { id: 'c', label: 'include' }, { id: 'd', label: null }];
  const rubric = (revision, rule, labels) => ({ revision, rule, predictions: reference.map(({ id }, i) => ({ id, label: labels[i] })) });
  const first = rubric('v1', 'Require a named group exercise.', ['include', 'exclude', 'exclude', 'include']);
  const second = rubric('v2', 'Accept a named group or paired exercise.', ['include', 'exclude', 'include', 'exclude']);
  const frozen = { first: snapshotSha256(first), second: snapshotSha256(second), reference: snapshotSha256(reference) };
  const receipt = compareRubrics(reference, first, second, frozen);
  assert.deepEqual(receipt.resolvedIds, ['a', 'b', 'c']);
  assert.deepEqual(receipt.unresolvedReferenceIds, ['d']);
  assert.deepEqual(receipt.comparisons, [
    { revision: 'v1', rule: first.rule, tested: 3, errors: 1, disagreementIds: ['c'] },
    { revision: 'v2', rule: second.rule, tested: 3, errors: 0, disagreementIds: [] },
  ]);
  assert.throws(() => compareRubrics(reference, first, { ...second, rule: 'Changed after freezing.' }, frozen), /digests/);
  const missing = { ...second, predictions: second.predictions.slice(0, 3) };
  assert.throws(() => compareRubrics(reference, first, missing, { ...frozen, second: snapshotSha256(missing) }), /same cases/);
});

function fictionalRegistry() {
  const trialId = 'NCT00000000';
  const early = { trialId, revision: 'toy-rev-1', observedOn: '2020-01-01', phase: 'toy-pilot', recruitment: 'recruiting',
    eligibility: 'Toy protocol: group exercises.', protocolOutcome: 'Toy outcome: count folded pages.' };
  const late = { ...early, revision: 'toy-rev-2', observedOn: '2020-02-01', recruitment: 'completed' };
  const conflict = { ...late, revision: 'toy-lookup-rev', eligibility: 'Toy protocol: paired exercises.' };
  const other = { ...late, trialId: 'NCT00000001', revision: 'toy-neighbor', phase: null, postedResults: false };
  const filtered = { id: 'filter', kind: 'filtered', rawFilter: 'condition=fictional-folding', capturedOn: '2020-02-02', firstPage: 'p1',
    pages: [{ token: 'p1', next: 'p2', rows: [early] }, { token: 'p2', next: null, rows: [late, other] }] };
  const exact = { id: 'lookup', kind: 'exact', queryId: trialId, capturedOn: '2020-02-03', firstPage: 'id-page',
    pages: [{ token: 'id-page', next: null, rows: [conflict] }] };
  const interrupted = { ...filtered, id: 'interrupted', pages: filtered.pages.slice(0, 1) };
  return { trialId, filtered, exact, interrupted };
}

test('registry fixture tracks exact lookup, two pages, interrupted coverage, and all dated observations', () => {
  const { trialId, filtered, exact, interrupted } = fictionalRegistry();
  const result = registryWorklist([filtered, exact, interrupted], trialId);
  const [main, lookup, partial] = result.coverage;
  assert.deepEqual(main, { runId: 'filter', kind: 'filtered', capturedOn: '2020-02-02', rawFilter: 'condition=fictional-folding',
    queryId: null, pages: ['p1', 'p2'], missingPage: null, complete: true });
  assert.equal(lookup.queryId, trialId);
  assert.deepEqual(result.exactLookup, { trialId, locators: [{ runId: 'lookup', page: 'id-page', row: 1 }] });
  assert.deepEqual(partial.pages, ['p1']);
  assert.equal(partial.missingPage, 'p2');
  assert.equal(partial.complete, false);
  assert.equal(result.trials.length, 2);
  const [trial, other] = result.trials;
  assert.equal(trial.trialId, trialId);
  assert.equal(trial.lastObservedStatus, 'completed');
  assert.equal(trial.statusChanged, true);
  assert.deepEqual(trial.observations.filter(row => row.locator.runId === 'filter')
    .map(row => [row.locator.page, row.revision, row.observedOn, row.recruitment]), [
    ['p1', 'toy-rev-1', '2020-01-01', 'recruiting'], ['p2', 'toy-rev-2', '2020-02-01', 'completed'],
  ]);
  assert.equal(trial.observations.length, 4);
  assert.ok(trial.observations.every(row => row.protocolOutcome === 'Toy outcome: count folded pages.' && row.postedResults === 'unknown'));
  assert.deepEqual(trial.conflicts, [{ observedOn: '2020-02-01', field: 'eligibility',
    values: ['Toy protocol: paired exercises.', 'Toy protocol: group exercises.'] }]);
  assert.deepEqual(trial.observations.at(-1), { revision: 'toy-rev-2', observedOn: '2020-02-01', capturedOn: '2020-02-02',
    locator: { runId: 'filter', page: 'p2', row: 1 }, recruitment: 'completed', phase: 'toy-pilot',
    eligibility: 'Toy protocol: group exercises.', protocolOutcome: 'Toy outcome: count folded pages.', postedResults: 'unknown' });
  assert.equal(other.observations[0].phase, 'unknown');
  assert.equal(other.observations[0].postedResults, false);
  assert.deepEqual(registryWorklist([filtered], trialId).exactLookup.locators, []);
  const wrongId = structuredClone(exact);
  wrongId.pages[0].rows[0].trialId = other.trialId;
  assert.throws(() => registryWorklist([wrongId], trialId), /Invalid registry observation/);
});

test('metadata prefilter logs normalization and reviews unknown language; only a definitive year can exclude', () => {
  const policy = { revision: 'fold-v2', canonicalJournal: 'folding-review', language: 'en', minYear: 2000, maxYear: 2020,
    journalAliases: [{ alias: 'fold-rev', canonical: 'folding-review' }] };
  const records = [{ id: 'alias', journal: 'fold-rev', language: 'en', year: 2020 },
    { id: 'unknown', journal: 'folding-review', language: null, year: 2011 },
    { id: 'old', journal: 'fold-rev', language: null, year: 1999 }];
  const receipt = metadataPrefilter(records, policy);
  assert.equal(receipt.revision, 'fold-v2');
  assert.equal(receipt.policySha256, snapshotSha256(policy));
  const [alias, unknown, outside] = receipt.records;
  assert.deepEqual(alias.rules[0], { id: 'journal-alias', input: 'fold-rev', normalized: 'folding-review', outcome: 'match' });
  assert.equal(alias.disposition, 'review');
  assert.deepEqual(unknown.rules[1], { id: 'language-review', input: null, outcome: 'unknown' });
  assert.equal(unknown.disposition, 'review');
  assert.deepEqual(outside.rules[2], { id: 'year-range', input: 1999, min: 2000, max: 2020, outcome: 'outside' });
  assert.equal(outside.disposition, 'exclude-by-protocol-year');
});

function reportingScenario(unavailable = true) {
  const exports = [['database', ['d1', 'd2', 'd3', 'd4']], ['other-route', ['o1', 'o2', 'o3']]]
    .map(([id, recordIds]) => ({ id, recordIds, status: 'complete', exportSha256: sha(id) }));
  const links = [['database', 'd1', 'ra'], ['database', 'd2', 'rb'], ['database', 'd3', 'u'], ['database', 'd4', 'tx'],
    ['other-route', 'o1', 'ra'], ['other-route', 'o2', 'rc'], ['other-route', 'o3', 'fx']]
    .map(([exportId, recordId, reportId]) => ({ exportId, recordId, reportId, basis: 'Fictional reviewed identity.' }));
  const reports = [
    ['ra', 'include', 'include', 'study-1'], ['rb', 'include', 'include', 'study-1'], ['rc', 'include', 'include', 'study-2'],
    ['u', 'include', unavailable ? 'unavailable' : 'exclude', null, unavailable ? 'Fictional text could not be obtained.' : 'Later retrieved; wrong toy scope.'],
    ['tx', 'exclude', 'not-applicable', null, 'Wrong toy topic at triage.'], ['fx', 'include', 'exclude', null, 'Wrong toy scope after retrieval.'],
  ].map(([id, titleAbstract, fullText, studyId, reason]) => ({ id, revisionSha256: sha(id + fullText), titleAbstract, fullText, studyId, reason }));
  const bytes = Buffer.from(JSON.stringify({ kind: 'search-screening-handoff', schemaVersion: 1,
    protocolSha256: sha('frozen fictional protocol'), exports, links, reports }));
  const replay = spawnSync(process.execPath, [checker], { input: bytes, encoding: 'utf8', timeout: 10000 });
  assert.ifError(replay.error);
  assert.equal(replay.status, unavailable ? 1 : 0, replay.stderr);
  return { bytes, receipt: JSON.parse(replay.stdout) };
}

test('branch reporting counts two routes, records, unique reports, nonretrieval, exclusions and unique studies', () => {
  const { bytes, receipt } = reportingScenario();
  assert.equal(receipt.status, 'not-ready');
  const checklist = { handoffSha256: sha(bytes), sources: 'Toy appendix, discovery table', selection: 'Toy results, selection ledger',
    includedStudies: 'Toy appendix, study-to-report table' };
  const result = reportingBranches(bytes, receipt, checklist);
  assert.deepEqual(result.routes, [
    { id: 'database', identified: 4, duplicates: 0, screened: 4, screenedOut: 1, sought: 3, notRetrieved: 1, assessed: 2, fullTextExcluded: 0, includedReports: 2 },
    { id: 'other-route', identified: 3, duplicates: 1, screened: 2, screenedOut: 0, sought: 2, notRetrieved: 0, assessed: 2, fullTextExcluded: 1, includedReports: 1 },
  ]);
  assert.deepEqual(result.provisionalStudyIds, ['study-1', 'study-2']);
  assert.equal(result.includedReports, 3);
  assert.equal(result.status, 'provisional-branch-report');
  assert.match(result.rendered, /database: .*not retrieved 1; assessed 2; full-text excluded 0/);
  assert.match(result.rendered, /other-route: .*not retrieved 0; assessed 2; full-text excluded 1/);
  assert.deepEqual(result.checklist, checklist);
  assert.throws(() => reportingBranches(bytes, receipt, { ...checklist, selection: '' }), /checklist pointers/);
  assert.throws(() => reportingBranches(Buffer.concat([bytes, Buffer.from('\n')]), receipt, checklist), /exact bytes/);
});

test('reuse existing crosswalk for matching estimands, linked no-pool branch and study/appraisal closeout blockers', () => {
  const { bytes, receipt } = reportingScenario(false);
  const studyIds = ['study-1', 'study-2'];
  const crosswalk = { schemaVersion: 1, handoffSha256: sha(bytes), flowStudyIds: studyIds,
    synthesis: studyIds.map(studyId => ({ studyId, estimandId: 'toy-count' })),
    appraisals: studyIds.map(studyId => ({ studyId, locator: `Toy checklist/${studyId}` })),
    sensitivities: [{ id: 'omit-second', retainedStudyIds: ['study-1'], omissions: [{ studyId: 'study-2', reason: 'Different toy session.' }] }],
    registrationDisclosure: 'This is a fictional unregistered review.' };
  const run = (proposed = crosswalk) => reconcileReporting(bytes, receipt, proposed);
  const common = run();
  assert.equal(common.estimandCheck, 'common');
  assert.equal(common.flow.includedReports, 3);
  assert.equal(common.flow.includedStudies, common.synthesisStudyCount);
  assert.deepEqual(common.studyIds, crosswalk.appraisals.map(row => row.studyId));
  const mismatch = structuredClone(crosswalk);
  mismatch.synthesis[1].estimandId = 'toy-duration';
  assert.throws(() => run(mismatch), /no-pool rationale/);
  mismatch.noPool = { reason: 'The toy duration does not estimate the toy count.', sensitivityId: 'omit-second' };
  assert.deepEqual(run(mismatch).noPool, mismatch.noPool);
  assert.equal(run(mismatch).estimandCheck, 'mismatched');
  const unknown = structuredClone(crosswalk);
  unknown.synthesis[0].studyId = 'unknown-study';
  assert.throws(() => run(unknown), /Synthesis must name each included study/);
  assert.throws(() => run({ ...crosswalk, appraisals: crosswalk.appraisals.slice(0, 1) }), /Missing or invalid required study appraisal/);
});
