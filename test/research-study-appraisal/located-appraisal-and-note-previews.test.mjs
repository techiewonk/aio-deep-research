import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { maturityMatrix } from '../../skills/research-study-appraisal/scripts/check-claim-linked-appraisal-worklist.mjs';
import { selectedAppraisal } from '../../skills/research-study-appraisal/scripts/check-study-flow-bias-and-note-preview-appraisal.mjs';
import {
  appraisalProfile, englishTeachingBrief, previewPriorityNotes, versionedNotePreview,
} from '../../skills/research-study-appraisal/scripts/check-located-appraisal-and-note-previews.mjs';

const source = {
  'desk-r1': {
    abstract: ['The trial desk processed eight files with labeled trays and five without.'],
    methods: ['Two desks used a common file-count rule.', 'The recruitment route was not recorded.'],
    results: ['Both desks began with 20 files.', 'Follow-up was lost for 8 of 20 versus 2 of 20 files; reasons were not recorded.'],
  },
  'desk-r2': { abstract: ['The later note disputes transfer from quiet desks to busy desks.'] },
  'forecast-r1': {
    methods: ['Eligible files were prespecified.', 'The forecast uses a closure code recorded after the outcome.',
      'Outcome is date of closure.', 'The evaluation split was documented.'],
  },
};
const p = (revision, section, line) => ({ revision, section, line, quote: source[revision][section][line - 1] });
const desk = 'desk-r1';
const later = 'desk-r2';
const forecast = 'forecast-r1';

test('maturity stages leave the dated held register independent and withhold unsupported established use', () => {
  const registry = { status: 'pilot-listed', source: 'Fictional office trial register', date: '2026-01-05' };
  const evidence = p(desk, 'results', 1);
  const rows = maturityMatrix([
    { locator: evidence, registry },
    { locator: evidence, internalValidation: true, registry },
    { locator: { revision: 'other-office-r1', section: 'results', line: 1, quote: 'The second office repeated the check.' },
      independentReplication: true, registry, establishedUseEvidence: { review: 'insufficient' } },
  ]);
  assert.deepEqual(rows.map(row => row.stage), ['discovery', 'internal-validation', 'independent-replication']);
  assert.ok(rows.every(row => row.establishedUse === 'withheld'));
  assert.deepEqual(rows[2].registry, registry);
  assert.notEqual(rows[2].locator.revision, evidence.revision);
});

test('unexplained follow-up loss retains named evidence and an uncertain prognosis rationale', () => {
  const passage = p(desk, 'results', 2);
  const input = { source, revision: desk, profile: 'prognosis-training-v1', judgments: {
    'flow-and-timing': { judgment: 'unclear', reason: 'Unexplained differential loss; direction of bias is unknown.', passage },
  } };
  const result = appraisalProfile(input);
  assert.equal(result.overall, 'uncertain');
  assert.deepEqual(result.rows.find(row => row.domain === 'flow-and-timing'), {
    domain: 'flow-and-timing', judgment: 'unclear', reason: input.judgments['flow-and-timing'].reason, locator: passage,
  });
  assert.match(result.rationale, /flow-and-timing: Unexplained differential loss; direction of bias is unknown/);
  assert.throws(() => appraisalProfile({ ...input, judgments: {
    'flow-and-timing': { ...input.judgments['flow-and-timing'], passage: { ...passage, quote: 'No loss.' } },
  } }), /Unchecked passage/);
});

test('select only the priority note, apply an exact abstract fill, and repair its saved link without writes', () => {
  const body = '# Desk notes\n## Summary\nTODO\n\n## Methods\nTODO\n\n## Links\n[Curated comparison](comparison.md)\n## Annotation\nKeep this reviewer note.\n';
  const notes = [
    { id: 'alpha', revision: desk, path: 'notes/alpha.md', body },
    { id: 'beta', revision: desk, path: 'notes/beta.md', body },
    { id: 'gamma', revision: desk, path: 'notes/gamma.md', body: '# Already complete\n' },
  ];
  const priority = [
    { id: 'gamma', priority: 'high', incomplete: false, link: 'notes/gamma.md' },
    { id: 'beta', priority: 'high', incomplete: true, link: 'notes/old-beta.md' },
    { id: 'alpha', priority: 'low', incomplete: true, link: 'notes/alpha.md' },
  ];
  const proposal = { Summary: p(desk, 'abstract', 1), Methods: p(desk, 'methods', 1) };
  const saved = structuredClone(notes);
  const before = structuredClone({ notes, priority, saved });
  const output = previewPriorityNotes({ notes, priority, saved, source, proposal });
  assert.deepEqual([output.scope, output.fullText], ['abstract-only', 'unavailable']);
  assert.deepEqual(output.changes.map(row => [row.section, row.evidence]), [['Summary', proposal.Summary]]);
  assert.deepEqual(output.skips, [{ section: 'Methods', reason: 'no checked passage for section' }]);
  assert.deepEqual(output.notes.map(note => note.body), [body, body.replace('TODO', proposal.Summary.quote), notes[2].body]);
  assert.deepEqual(output.priority, [priority[0], { ...priority[1], link: 'notes/beta.md' }, priority[2]]);
  assert.deepEqual({ notes, priority, saved }, before);
  const rerun = previewPriorityNotes({ notes: output.notes, priority: output.priority, saved: structuredClone(output.notes), source, proposal });
  assert.deepEqual(rerun.changes, []);
  assert.deepEqual([rerun.notes, rerun.priority], [output.notes, output.priority]);
  assert.throws(() => previewPriorityNotes({ notes, priority, saved: saved.filter(row => row.id !== 'beta'), source, proposal }), /Unverified saved note/);
});

test('an English brief grounds a worked difference and experiment map, distinguishes rebuttal and conjecture, and does not run a check', () => {
  const held = p(desk, 'abstract', 1);
  const rebuttal = p(later, 'abstract', 1);
  const proposed = 'Repeat the count at a busy desk.';
  const input = { source, revision: desk, rebuttalRevision: later, statements: [
    { kind: 'author', text: held.quote, passage: held },
    { kind: 'external', text: rebuttal.quote, passage: rebuttal },
    { kind: 'inference', text: 'The observed difference is three files.', passage: held },
    { kind: 'conjecture', text: 'A busy desk may be a counterexample.' },
    { kind: 'conjecture', text: proposed },
  ], derivation: { treatment: 8, comparison: 5, passage: held },
  experimentMap: [{ question: 'How many files did the labeled-tray desk process relative to the other desk?', passage: held }],
  proposedChecks: [proposed] };
  const brief = englishTeachingBrief(input);
  assert.equal(brief.language, 'en');
  assert.deepEqual(brief.workedExample, { tag: 'inference', locator: held, equation: '8 − 5 = 3' });
  assert.deepEqual(brief.experimentMap, [{ question: input.experimentMap[0].question, locator: held }]);
  assert.deepEqual(brief.claims.map(row => [row.tag, row.locator]), [
    ['author', held], ['external', rebuttal], ['inference', held], ['conjecture', undefined], ['conjecture', undefined],
  ]);
  assert.deepEqual(brief.proposedChecks, [{ text: proposed, tag: 'conjecture', status: 'not-performed' }]);
  assert.throws(() => englishTeachingBrief({ ...input, rebuttalRevision: desk }), /Expected a located rebuttal/);
});

test('version mismatch, stale note, and unresolved figure block readiness without touching the note store', () => {
  const sha = text => createHash('sha256').update(text).digest('hex');
  const oldNote = 'Saved desk note.';
  const note = 'Edited desk note.';
  const store = new Map([['notes/desk.md', oldNote]]);
  const text = 'This text could appear unchanged in both versions.';
  const plan = '{"language":"en","figures":["figure-1"]}';
  const receipt = { revision: desk, pins: { note: sha(oldNote), source: sha(text), plan: sha(plan) },
    language: { code: 'en', status: 'reviewed' }, figures: [{ id: 'figure-1', status: 'unresolved' }], decision: 'reviewed' };
  const input = { requestedRevision: desk, suppliedRevision: later, note, source: text, plan, receipt };
  const gated = versionedNotePreview(input);
  assert.deepEqual(gated.holds, ['Unmatched note', 'Unresolved figure: figure-1', 'Alternate source revision supplied',
    'Unmatched receipt revision']);
  assert.equal(gated.ready, false);
  assert.equal(gated.disposition, 'no-save');
  const reviewed = { ...receipt, figures: [{ id: 'figure-1', status: 'reviewed', reason: 'Checked in the mock review.' }] };
  assert.equal(versionedNotePreview({ ...input, suppliedRevision: desk, note: oldNote, receipt: reviewed }).ready, true);
  assert.deepEqual([...store], [['notes/desk.md', oldNote]]);
});

test('selected-item scoring matches hand counts and retains located unknown recruitment and differential loss', () => {
  const cc = selectedAppraisal(source, desk, 'case-control-v1', {
    'case-definition': { judgment: 'met', note: 'A common counting rule was given.', passage: p(desk, 'methods', 1) },
    'control-recruitment': { judgment: 'unclear', note: 'Recruitment route is unknown.', passage: p(desk, 'methods', 2) },
  });
  const follow = selectedAppraisal(source, desk, 'follow-up-v1', {
    'group-counts': { judgment: 'met', note: 'Both starting counts given.', passage: p(desk, 'results', 1) },
    'balanced-follow-up': { judgment: 'not-met', note: 'Differential loss of 8 versus 2, unexplained.', passage: p(desk, 'results', 2) },
  });
  assert.deepEqual([cc.earned, cc.rated, cc.possible], [1, 1, 2]);
  assert.deepEqual([follow.earned, follow.rated, follow.possible], [1, 2, 2]);
  assert.deepEqual(cc.rows.map(row => row.locator), [p(desk, 'methods', 1), p(desk, 'methods', 2)]);
  assert.deepEqual(follow.rows.map(row => row.locator), [p(desk, 'results', 1), p(desk, 'results', 2)]);
  assert.deepEqual(cc.criticalLimitations, [cc.rows[1]]);
  assert.deepEqual(follow.criticalLimitations, [follow.rows[1]]);
});

test('the supplied predictor-leakage coding blocks positive overall appraisal despite other clear domains', () => {
  const passage = p(forecast, 'methods', 2);
  const judgments = {
    participants: { judgment: 'clear', reason: 'Eligibility prespecified.', passage: p(forecast, 'methods', 1) },
    predictors: { judgment: 'critical', reason: 'Predictor leakage: closure code is unavailable at prediction time.', passage },
    outcome: { judgment: 'clear', reason: 'Outcome defined.', passage: p(forecast, 'methods', 3) },
    analysis: { judgment: 'clear', reason: 'Split described.', passage: p(forecast, 'methods', 4) },
  };
  const result = appraisalProfile({ source, revision: forecast, profile: 'prediction-training-v1', judgments });
  assert.equal(result.overall, 'blocked');
  assert.deepEqual(result.rows.find(row => row.domain === 'predictors').locator, passage);
  assert.match(result.rationale, /^predictors: Predictor leakage/);
});
