import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { citationWorklist as sourceCitationWorklist } from '../../skills/research-citation-verification/scripts/check-citation-occurrence-receipts-and-source-chains.mjs';
import { at } from '../../skills/research-manuscript-peer-review/scripts/check-overlap-receipt-crosswalk-and-reporting-review.mjs';
import { draftRevision, evaluateReview, rubric } from '../../skills/research-manuscript-peer-review/scripts/check-applicability-and-critical-review-gate.mjs';
import { auditCatalogTrial, catalogReceiptStatus, citationWorklist } from '../../skills/research-manuscript-peer-review/scripts/check-reporting-applicability-and-exact-records.mjs';

const cli = fileURLToPath(new URL('../../bin/aio-deep-research.mjs', import.meta.url));

const sha = text => createHash('sha256').update(text).digest('hex');

function fixture({ repaired = false } = {}) {
  // This standard exists only for these fictional catalog records.
  const checklistExcerpt = JSON.stringify({ version: 'catalog-reporting-v1', design: 'catalog-trial', items: [
    { id: 'source-dates', prompt: 'Give the catalog search dates.', conditional: false },
    { id: 'eligibility', prompt: 'Specify the catalog inclusion threshold.', conditional: false },
    { id: 'device-calibration', prompt: 'If a physical timer was used, locate its calibration.', conditional: true },
    { id: 'allocation-concealment', prompt: 'State how the organizers kept upcoming display assignments hidden.', conditional: false },
  ] });
  const records = {
    draft: [
      repaired ? 'Sources — The card catalog was searched on fictional day 6.' : 'Sources — We searched the card catalog.',
      repaired ? 'Eligibility — Include cards with at least three labels.' : 'Eligibility — Include sufficiently detailed cards.',
      'Scope — All timing was simulated; no physical timer was used.',
      'Screening tally — screened: 10; excluded: 4; included: 6.',
      `Flow transcription — included: ${repaired ? 6 : 7}.`,
      'Estimate headline: 4.00 points; n=20.',
      repaired ? 'Context [@guide].' : 'Context [@ghost].',
      repaired ? 'Allocation — Organizers opened sealed assignment cards after enrollment.' : 'Allocation — Cards assigned the displays.',
    ].join('\n'),
    ledger: 'Ledger unrelated: 4.00 points; n=20.\nLedger headline: 4.00 points; n=20.',
    bibliography: '@book{guide,title={Fictional Catalog Guide}}',
  };
  const loc = line => at(records, 'draft', line);
  return { records, checklistExcerpt, checklistSha256: sha(checklistExcerpt), assessments: [
    { id: 'source-dates', status: repaired ? 'present' : 'missing', evidence: loc(1), reason: repaired ? 'Search date given.' : 'Inspected source paragraph names no date.' },
    { id: 'eligibility', status: repaired ? 'present' : 'unclear', evidence: loc(2), reason: repaired ? 'Minimum labels specified.' : 'No threshold for sufficient detail.' },
    { id: 'device-calibration', status: 'inapplicable', evidence: loc(3), reason: 'No physical timer in the stated scope.' },
    ...(repaired ? [{ id: 'allocation-concealment', status: 'present', evidence: loc(8), reason: 'Opening sequence described.' }] : []),
  ], flow: { screening: loc(4), figure: loc(5) }, claims: [{ id: 'headline', draft: loc(6), ledger: at(records, 'ledger', 2) }] };
}

test('shared manuscript crosswalk: current criteria, independent findings, revision invalidation and theoretical review', () => {
  const input = fixture();
  const report = auditCatalogTrial(input);
  assert.deepEqual(report.checklist.map(({ id, status, evidence }) => [id, status, evidence?.line ?? null]), [
    ['source-dates', 'missing', 1], ['eligibility', 'unclear', 2], ['device-calibration', 'inapplicable', 3],
    ['allocation-concealment', 'not-recorded', null],
  ]);
  assert.ok(report.checklist.every(({ reason }) => reason.trim()));
  assert.equal(report.checklistVersion, 'catalog-reporting-v1');
  assert.deepEqual(report.flow, { status: 'inconsistent', expected: 6, included: 6, shown: 7, ...input.flow });
  assert.deepEqual(report.claims, [{ ...input.claims[0], status: 'declared-values-match' }]);
  assert.deepEqual(report.citations, [{ id: '7:9', code: 'unheld-reference', reference: 'ghost', evidence: at(input.records, 'draft', 7) }]);
  assert.deepEqual(report.blockers, ['item:source-dates', 'item:eligibility', 'item:allocation-concealment',
    'flow:count-mismatch', 'citation:7:9:unheld-reference']);
  assert.equal(report.readiness, 'withheld');

  const wrongRow = structuredClone(input);
  wrongRow.claims[0].ledger = at(input.records, 'ledger', 1);
  assert.equal(auditCatalogTrial(wrongRow).claims[0].status, 'binding-mismatch');
  const wrongChecklist = { ...input, checklistExcerpt: `${input.checklistExcerpt} ` };
  assert.throws(() => auditCatalogTrial(wrongChecklist), /checklist digest mismatch/i);
  const wrongDisposition = structuredClone(input);
  wrongDisposition.assessments[0].status = 'inapplicable';
  assert.throws(() => auditCatalogTrial(wrongDisposition), /unconditional item/i);
  assert.equal(catalogReceiptStatus(report, input), 'current');
  const revised = fixture({ repaired: true });
  assert.equal(catalogReceiptStatus(report, revised), 'stale');
  assert.throws(() => auditCatalogTrial({ ...revised, assessments: input.assessments }), /stale or incorrect locator/i);
  const fresh = auditCatalogTrial(revised);
  assert.deepEqual(fresh.blockers, []);
  assert.equal(fresh.readiness, 'not-assessed');

  const lines = ['We give a model for sorting fictional catalog cards.', 'The equivalence follows by a reduction not spelled out here.',
    'The manuscript contains only a theoretical argument, without empirical data.'];
  const revision = draftRevision('theoretical', lines);
  const evidence = line => ({ line, quote: lines[line - 1], revision });
  const theoretical = evaluateReview({ rubricVersion: rubric.version, draft: { kind: 'theoretical', lines, revision },
    assessments: rubric.criteria.filter(row => !row.empiricalOnly).map(({ id }) => ({ id,
      score: id === 'reasoning' ? 1 : 2, evidence: evidence(id === 'reasoning' ? 2 : 1) })),
    findings: [{ id: 'proof-detail', severity: 'critical', state: 'open', evidence: evidence(2),
      closureCheck: 'Locate the missing reduction steps in a revised proof and review them.' }],
  });
  const reasoning = theoretical.criteria.find(({ id }) => id === 'reasoning');
  assert.equal(rubric.anchors[reasoning.score], 'Present but missing material detail');
  assert.deepEqual(reasoning.evidence, evidence(2));
  assert.deepEqual(theoretical.criteria.filter(({ status }) => status === 'inapplicable'), [
    { id: 'empirical-methods', status: 'inapplicable', reason: 'empirical-only', score: null },
    { id: 'data-access', status: 'inapplicable', reason: 'empirical-only', score: null },
  ]);
  assert.ok(theoretical.scorePercent >= rubric.highThreshold);
  assert.deepEqual(theoretical.blockers, ['proof-detail']);
  assert.equal(theoretical.readiness, 'withheld');
});
