import assert from 'node:assert/strict';
import test from 'node:test';
import {
  reviewBoundaries, reviewPromises, reviewRefinements,
} from '../../../skills/research-code-review/scripts/check-refinement-boundaries-and-interface-promises.mjs';

// One synthetic classroom supply summary; no real records or external actions.
const before = 'classroom-v1';
const after = 'classroom-v2';
const seed = '[{"kit":"paper","score":0.125,"units":3},{"kit":"pencil","score":0.375,"units":5}]';
const expectedArtifact = { kits: ['paper', 'pencil'], score: 0.25 };
const summary = (rows, cutoff = 3) => {
  const eligible = rows.filter(({ units }) => units >= cutoff);
  return { kits: eligible.map(({ kit }) => kit), score: eligible.reduce((sum, row) => sum + row.score, 0) / eligible.length };
};
const strictParse = text => {
  const rows = JSON.parse(text);
  if (rows.some(({ units }) => !Number.isInteger(units) || units < 0)) throw new RangeError('invalid units');
  return rows;
};
const rejection = (parse, text) => {
  try { parse(text); return 'accepted'; } catch (error) { return error.name; }
};
const checks = (actual, { syntax, domain } = {}) => [
  { id: 'artifact', expected: expectedArtifact, reference: true, observed: { scope: after, value: actual } },
  { id: 'malformed', expected: 'SyntaxError', ...(syntax && { observed: { scope: after, value: syntax } }) },
  { id: 'invalid-units', expected: 'RangeError', ...(domain && { observed: { scope: after, value: domain } }) },
];
const observe = (id, expected, value, consumer, scope = after) => ({ id, expected, observed: { scope, value }, consumer });
const available = why => ({ viable: true, why });
const proposal = (id, changes) => ({
  id, goalFit: true, reason: 'Reduce duplicate paths without changing the fixture contract.',
  alternatives: { canonical: available('Keep one implementation and the caller constraints.') },
  pins: [before, after],
  consumers: [before, after].map(pin => ({ pin, inspected: true, ids: [], oldImporters: [] })),
  checks: checks(summary(strictParse(seed)), {
    syntax: rejection(strictParse, '[{'), domain: rejection(strictParse, '[{"units":-1}]'),
  }),
  ...changes,
});

test('rank parser consolidation first and hold weakened or incomplete baselines open', () => {
  const reference = summary(strictParse(seed));
  assert.deepEqual(reference, expectedArtifact);
  const broken = { ...reference, score: Math.round(reference.score) };
  assert.equal(Math.round(expectedArtifact.score), Math.round(broken.score)); // weaker oracle accepts the regression
  const rows = strictParse(seed);
  const scan = list => list.filter(row => row.units >= 3);
  const names = list => list.map(row => row.kit);
  const score = list => list.reduce((sum, row) => sum + row.score, 0) / list.length;
  const repeated = list => ({ kits: names(scan(list)), score: score(scan(list)) }); // two full source scans
  const shared = list => { const eligible = scan(list); return { kits: names(eligible), score: score(eligible) }; }; // one
  assert.deepEqual(repeated(rows), expectedArtifact);
  assert.deepEqual(shared(rows), expectedArtifact);
  const reviewed = reviewRefinements({ scope: after, proposals: [
    proposal('optional-error-wrapper', { alternatives: { omit: available('Existing error is adequate.') } }),
    proposal('precision-wrapper', { reason: '', alternatives: { canonical: available('Use the existing numeric helper.') },
      checks: checks(broken, { syntax: rejection(strictParse, '[{') }) }),
    proposal('duplicate-parser', { materialIssue: 'Two parsers drift on validation; share syntax and retain the domain guard.',
      scanCount: { before: 2, after: 1 },
      alternatives: { platform: available('Use JSON.parse with the caller-specific units guard.') } }),
    proposal('missing-domain-guard', { checks: checks(reference, {
      syntax: rejection(JSON.parse, '[{'), domain: rejection(JSON.parse, '[{"units":-1}]'),
    }) }),
  ] });
  assert.equal(reviewed[0].id, 'duplicate-parser');
  const [parser, polish, precision, noGuard] = reviewed;
  assert.equal(parser.simpler, 'platform');
  assert.equal(parser.status, 'fixture-checks-preserved');
  assert.deepEqual(parser.scanCount, { before: 2, after: 1 });
  assert.equal(parser.runtime, 'unmeasured');
  assert.equal(polish.priority, 'optional');
  assert.equal(precision.simpler, 'canonical');
  assert.deepEqual(precision.invariants, [
    { id: 'artifact', status: 'failed' }, { id: 'malformed', status: 'preserved' }, { id: 'invalid-units', status: 'not-run' },
  ]);
  assert.deepEqual(precision.blockers, ['missing-rationale-or-simpler-option', 'original-checks-unfinished']);
  assert.equal(noGuard.status, 'open');
  assert.deepEqual(noGuard.invariants.at(-1), { id: 'invalid-units', status: 'failed' });
});

test('provisional omission, retirement, defaults, threshold and bounded retry', () => {
  const rows = strictParse(seed);
  const reference = summary(rows);
  const omit = { omit: available('No consumer in either inspected contract.') };
  const inventory = (ids, oldImporters = []) => [before, after].map(pin => ({
    pin, inspected: true, ids, oldImporters: pin === after ? oldImporters : [],
  }));
  const readers = ['classroom/notebook', 'classroom/report'];
  const canonical = cutoff => summary(rows, cutoff);
  const replay = cap => {
    let attempts = 0;
    while (attempts < cap) { attempts++; if (attempts === 2) return { attempts, artifact: reference }; }
    return { attempts, artifact: null };
  };
  const rowsUnderReview = [
    proposal('migration-wrapper', { alternatives: omit, checks: checks(undefined).slice(1) }),
    proposal('unrelated-adapter', { goalFit: false, alternatives: omit, checks: checks(undefined).slice(1) }),
    proposal('legacy-normalizer', { consumers: inventory([readers[0]], ['classroom/notebook:import-normalizer']),
      checks: [...proposal('baseline').checks, observe('notebook', reference, reference, readers[0], before)] }),
    proposal('hidden-default', { consumers: inventory(readers), checks: [...proposal('baseline').checks,
      observe('notebook', expectedArtifact, canonical(3), readers[0]),
      observe('report', expectedArtifact, canonical(3), readers[1])] }),
    proposal('exclusive-threshold', { materialIssue: 'A competing cutoff omits the exact threshold sample.',
      checks: [...proposal('baseline').checks, observe('threshold', ['paper'], rows.filter(row => row.units === 3 && row.units > 3).map(row => row.kit))] }),
    proposal('canonical-threshold', { checks: [...proposal('baseline').checks,
      observe('threshold', ['paper'], rows.filter(row => row.units === 3 && row.units >= 3).map(row => row.kit))] }),
    proposal('bounded-retry', { checks: [...proposal('baseline').checks,
      observe('exhaustion', { attempts: 1, artifact: null }, replay(1)),
      observe('success', { attempts: 2, artifact: expectedArtifact }, replay(3))] }),
    proposal('unbounded-replacement', { checks: [...proposal('baseline').checks,
      observe('exhaustion', { attempts: 1, artifact: null }, replay(3))] }),
  ];
  const result = Object.fromEntries(reviewRefinements({ scope: after, proposals: rowsUnderReview }).map(row => [row.id, row]));
  for (const id of ['migration-wrapper', 'unrelated-adapter']) {
    assert.equal(result[id].simpler, 'omit');
    assert.deepEqual(result[id].knownConsumers, []);
    assert.equal(result[id].status, 'open');
  }
  assert.equal(result['unrelated-adapter'].goalFit, false);
  assert.deepEqual(result['legacy-normalizer'].oldImporters, ['classroom/notebook:import-normalizer']);
  assert.deepEqual(result['legacy-normalizer'].blockers, ['old-importer-remains', 'original-checks-unfinished']);
  assert.deepEqual(result['hidden-default'].knownConsumers, readers);
  assert.equal(result['hidden-default'].status, 'fixture-checks-preserved');
  assert.equal(result['exclusive-threshold'].status, 'open');
  assert.equal(result['canonical-threshold'].status, 'fixture-checks-preserved');
  assert.equal(result['bounded-retry'].status, 'fixture-checks-preserved');
  assert.equal(result['unbounded-replacement'].status, 'open');
});

test('anchor dependency and ownership findings; leave the dynamic edge unknown', () => {
  const rules = [
    { id: 'D-1', location: 'decisions/dependencies:4', text: 'Checker may import schema, not CLI.', accepted: true,
      from: 'checker', allow: ['schema'], deny: ['cli'] },
    { id: 'D-2', location: 'decisions/dependencies:8', text: 'Read-only ingestion must not import writer.', accepted: true,
      from: 'ingest', allow: [], deny: ['writer'] },
    { id: 'D-3', location: 'decisions/dependencies:12', text: 'The kit report cache has one owner.', accepted: true, maxOwners: 1 },
  ];
  const edges = [
    { from: 'checker', to: 'cli', kind: 'static', location: 'checker.mjs:1', ruleId: 'D-1' },
    { from: 'checker', to: 'schema', kind: 'static', location: 'checker.mjs:2', ruleId: 'D-1' },
    { from: 'ingest', to: 'writer', kind: 'static', location: 'ingest.mjs:3', ruleId: 'D-2' },
    { from: 'ingest', to: 'unresolved', kind: 'dynamic', location: 'ingest.mjs:9' },
  ];
  const ownership = [{ ruleId: 'D-3', entries: [
    { owner: 'report', location: 'report.mjs:7' }, { owner: 'summary', location: 'summary.mjs:9' },
  ], sample: { input: seed, outputs: { report: summary(strictParse(seed), 4), summary: summary(strictParse(seed), 3) } } }];
  const result = reviewBoundaries({ rules, edges, ownership });
  assert.equal(result.staticGate, 'failed');
  assert.deepEqual(result.imports.map(edge => edge.status), ['prohibited', 'allowed', 'prohibited', 'unknown']);
  assert.deepEqual(result.imports[0], { from: 'checker', to: 'cli', location: 'checker.mjs:1', status: 'prohibited',
    rule: { id: 'D-1', location: 'decisions/dependencies:4', text: rules[0].text } });
  assert.equal(result.imports[2].location, 'ingest.mjs:3');
  assert.deepEqual(result.imports[2].rule, { id: 'D-2', location: 'decisions/dependencies:8', text: rules[1].text });
  assert.equal(result.findings[0].status, 'demonstrated-inconsistency');
  assert.deepEqual(result.findings[0].entries, ownership[0].entries);
  assert.equal(result.findings[0].rule.id, 'D-3');
  assert.equal(result.findings.at(-1).location, 'ingest.mjs:9');
  assert.equal(reviewBoundaries({ rules, edges: [edges[1]], ownership: [] }).staticGate, 'passed');
  assert.equal(reviewBoundaries({ rules, edges: [edges[3]], ownership: [] }).staticGate, 'incomplete');
});

test('flag a removed field and a same-key unit break without clearing unknown clients', () => {
  const inputs = {
    before: { revision: before, location: 'contracts/v1:response', fields: {
      duration: { required: true, unit: 'seconds', location: 'contracts/v1:duration' },
      kits: { required: true, location: 'contracts/v1:kits' },
    } },
    after: { revision: after, location: 'contracts/v2:response', fields: {
      duration: { required: true, unit: 'milliseconds', location: 'contracts/v2:duration' },
    } },
    clients: [{ location: 'classroom/notebook:kit-summary', fields: ['duration', 'kits'] }],
    inventoryComplete: false,
  };
  assert.deepEqual(reviewPromises(inputs), { status: 'breaking', unknownClients: true, changes: [
    { field: 'duration', kind: 'semantic-break', before: { revision: before, location: 'contracts/v1:duration' },
      after: { revision: after, location: 'contracts/v2:duration' }, affected: ['classroom/notebook:kit-summary'] },
    { field: 'kits', kind: 'required-field-removed', before: { revision: before, location: 'contracts/v1:kits' },
      after: { revision: after, location: 'contracts/v2:response' }, affected: ['classroom/notebook:kit-summary'] },
  ] });
  // Notebook migration witness for duration only; this does not repair the removed field.
  const oldResponse = { duration: 2.5, kits: expectedArtifact.kits };
  const nextResponse = { duration: 2500 };
  const oldNotebookMinutes = response => response.duration / 60;
  const newNotebookMinutes = response => response.duration / 1000 / 60;
  assert.notEqual(oldNotebookMinutes(nextResponse), oldNotebookMinutes(oldResponse));
  assert.equal(newNotebookMinutes(nextResponse), oldNotebookMinutes(oldResponse));
  assert.equal(Object.hasOwn(nextResponse, 'kits'), false);
  assert.equal(reviewPromises({ ...inputs, after: { ...inputs.after, revision: '' } }).status, 'unknown');
});
