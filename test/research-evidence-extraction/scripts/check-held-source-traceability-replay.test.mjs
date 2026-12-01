import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as audit from '../../../skills/research-evidence-extraction/scripts/check-held-source-traceability-replay.mjs';

function freeze(fixture) {
  const bytes = JSON.stringify(fixture);
  return Object.freeze({ bytes, revision: createHash('sha256').update(bytes).digest('hex') });
}
const chapter = freeze({ id: 'toy-desk-chapter', sections: [
  { locator: '§1', text: 'The tray stays flat.', author: 'Chapter author' },
  { locator: '§2', text: 'The tray tilts.', author: 'Chapter author' },
  { locator: '§3', text: null, author: 'Chapter author' },
], conflicts: [['§1', '§2']] });
const scope = { jurisdiction: 'Toy Coast', date: '2025-04-01' };
const desk = '1. flat tray; side rail\n2. depends on 1; spring clip\n3. depends on 9; corner notch';
const refText = 'flat tray\nside rail\ncorner notch\nFIG. 1: 12 = flat tray\nFIG. 2: 12 = side rail';
const claims = freeze({ id: 'toy-claim-corpus', documents: [
  { id: 'toy-desk', family: 'toy-alpha', ...scope, text: desk },
  { id: 'toy-bin', family: 'toy-beta', ...scope, text: '1. folded tab' },
  { id: 'toy-outsider', family: 'toy-gamma', ...scope, jurisdiction: 'Toy Hills', text: '1. carry loop' },
  { id: 'toy-other-date', family: 'toy-delta', ...scope, date: '2025-04-02', text: '1. carry loop' },
] });
const reference = freeze({ id: 'toy-desk-disclosure', text: refText });
const trace = () => audit.patentTrace(claims, reference, scope, [
  { feature: 'flat tray' }, { feature: 'hinged tab', candidate: 'folded tab' }, { feature: 'carry loop' },
]);

function exact(span, source, snapshot, text, expected, locator) {
  assert.equal(span.source, source);
  assert.equal(span.revision, snapshot.revision);
  assert.equal(span.text, expected);
  assert.equal(span.locator, locator);
  assert.ok(Number.isInteger(span.start) && Number.isInteger(span.end) && span.start >= 0 && span.end > span.start);
  assert.equal(text.slice(span.start, span.end), expected);
}
function spanning(report) {
  const [, dependent, dangling] = report.corpus[0].claims;
  assert.equal(dependent.dependency.status, 'resolved');
  assert.equal(dangling.dependency.status, 'dangling');
  exact(dangling.dependency.span, 'toy-desk', claims, desk, 'depends on 9', 'line 3');
  const missing = report.trace.find(row => row.claim.text === 'spring clip');
  exact(missing.claim, 'toy-desk', claims, desk, 'spring clip', 'line 2');
  assert.deepEqual([missing.matches, missing.status], [[], 'unknown']);
  const match = report.trace.find(row => row.claim.text === 'corner notch');
  exact(match.claim, 'toy-desk', claims, desk, 'corner notch', 'line 3');
  assert.equal(match.status, 'observed-match');
  exact(match.matches[0], 'toy-desk-disclosure', reference, refText, 'corner notch', 'line 3');
  assert.deepEqual(Object.keys(report).sort(), ['conflicts', 'corpus', 'featureMap', 'scope', 'trace']);
}

test('F1 chapter original: two attributed statements and an unreadable section', () => {
  const { nodes } = audit.chapterMap(chapter);
  assert.deepEqual(nodes.map(node => [node.locator, node.kind, node.author, node.text]), [
    ['§1', 'author-statement', 'Chapter author', 'The tray stays flat.'],
    ['§2', 'author-statement', 'Chapter author', 'The tray tilts.'],
    ['§3', 'unresolved', undefined, undefined],
  ]);
});
test('F1 chapter consolidated: separate locators; conflict is inference without a reconciliation', () => {
  const { nodes, pairs } = audit.chapterMap(chapter);
  assert.deepEqual(nodes.map(n => n.revision), Array(3).fill(chapter.revision));
  assert.deepEqual(pairs, [{ kind: 'analyst-inference', relation: 'conflict', basis: ['§1', '§2'] }]);
  assert.deepEqual(nodes[2], { locator: '§3', source: 'toy-desk-chapter', revision: chapter.revision, kind: 'unresolved', reason: 'unreadable' });
  assert.throws(() => audit.chapterMap({ ...chapter, bytes: `${chapter.bytes} ` }), /changed fixture/);
});
test('F1 disclosure original: independent and dependent; pending spring clip', () => {
  const report = trace();
  const [base, dependent] = report.corpus[0].claims;
  assert.deepEqual([base.kind, dependent.kind, dependent.dependency.target], ['independent', 'dependent', '1']);
  const missing = report.trace.find(row => row.claim.text === 'spring clip');
  assert.deepEqual([missing.status, missing.resolution, missing.matches], ['unknown', 'owner-review', []]);
});
test('F1 disclosure consolidated: numeral 12 conflict and unmatched claim have exact locators', () => {
  const report = trace();
  assert.equal(report.conflicts.length, 1);
  const [{ numeral, evidence, resolution }] = report.conflicts;
  assert.deepEqual([numeral, resolution], ['12', 'owner-review']);
  assert.equal(evidence.length, 2);
  exact(evidence[0].span, 'toy-desk-disclosure', reference, refText, 'FIG. 1: 12 = flat tray', 'line 4');
  exact(evidence[1].span, 'toy-desk-disclosure', reference, refText, 'FIG. 2: 12 = side rail', 'line 5');
  spanning(report);
});
test('F1 claim graph original: versioned spans and typed edges without inherited elements', () => {
  const rows = trace().corpus[0].claims;
  assert.deepEqual(rows.map(row => row.kind), ['independent', 'dependent', 'dependent']);
  rows.forEach((row, i) => exact(row.span, 'toy-desk', claims, desk, desk.split('\n')[i], `line ${i + 1}`));
  assert.deepEqual(rows.slice(1).map(row => [row.dependency.type, row.dependency.target, row.dependency.status]), [
    ['depends-on', '1', 'resolved'], ['depends-on', '9', 'dangling'],
  ]);
  rows.forEach((row, i) => row.elements.forEach((el, j) => exact(el, 'toy-desk', claims, desk,
    [['flat tray', 'side rail'], ['spring clip'], ['corner notch']][i][j], `line ${i + 1}`)));
  assert.deepEqual(rows[2].elements.map(el => el.text), ['corner notch']);
});
test('F1 claim graph consolidated: frozen spans, dangling dependency and unknown limitation, no legal verdict', () => spanning(trace()));
test('F1 feature map original: scoped families, tentative mapping and corpus-local no match', () => {
  const report = trace();
  assert.deepEqual(report.scope, { ...scope, families: ['toy-alpha', 'toy-beta'] });
  const [exactRow, tentative, unmatched] = report.featureMap;
  assert.deepEqual(report.featureMap.map(row => [row.feature, row.status]), [
    ['flat tray', 'exact'], ['hinged tab', 'uncertain'], ['carry loop', 'no-match-in-reviewed-corpus'],
  ]);
  assert.deepEqual([exactRow.evidence[0].family, tentative.evidence[0].family], ['toy-alpha', 'toy-beta']);
  exact(exactRow.evidence[0].span, 'toy-desk', claims, desk, 'flat tray', 'line 1');
  exact(tentative.evidence[0].span, 'toy-bin', claims, '1. folded tab', 'folded tab', 'line 1');
  assert.deepEqual(unmatched.evidence, []);
});
test('F1 feature map consolidated: frozen spans, dangling dependency and unknown limitation, no legal verdict', () => spanning(trace()));

test('F2 claim scope original: cite each Toy Coast desk claim match and keep missing clip unknown', () => {
  const report = trace();
  assert.equal(report.scope.jurisdiction, 'Toy Coast');
  const deskRows = report.trace.filter(row => row.claim.source === 'toy-desk');
  assert.deepEqual(deskRows.map(row => [row.claim.text, row.status]), [
    ['flat tray', 'observed-match'], ['side rail', 'observed-match'], ['spring clip', 'unknown'], ['corner notch', 'observed-match'],
  ]);
  deskRows.forEach((row, i) => exact(row.claim, 'toy-desk', claims, desk, row.claim.text, `line ${[1, 1, 2, 3][i]}`));
  deskRows.filter(row => row.status === 'observed-match').forEach((row, i) => {
    assert.equal(row.matches.length, 1);
    exact(row.matches[0], 'toy-desk-disclosure', reference, refText, row.claim.text, `line ${i + 1}`);
  });
  assert.deepEqual(deskRows[2].matches, []);
  assert.deepEqual(Object.keys(report).sort(), ['conflicts', 'corpus', 'featureMap', 'scope', 'trace']);
});
test('F2 claim scope consolidated: frozen spans, dangling dependency and unknown limitation, no legal verdict', () => spanning(trace()));

const legal = freeze({ id: 'toy-coast-authorities', jurisdiction: scope.jurisdiction,
  courts: [
    { id: 'toy-coast-high', jurisdiction: scope.jurisdiction, controls: true },
    { id: 'toy-coast-trial', jurisdiction: scope.jurisdiction, controls: false },
    { id: 'toy-hills-high', jurisdiction: 'Toy Hills', controls: false },
  ],
  dockets: ['a', 'b', 'c', 'd'].map(letter => ({ id: `docket-${letter}`, opinionId: `opinion-${letter}` })),
  opinions: [
    { id: 'opinion-a', court: 'toy-coast-high', date: '2024-01-01', holding: 'The desk rule applies to trays.', secondary: 'Digest: trays are discussed.' },
    { id: 'opinion-b', court: 'toy-coast-trial', date: '2024-02-01', holding: 'The side rail is outside this rule.', secondary: 'Digest: scope of rails.' },
    { id: 'opinion-c', court: 'toy-hills-high', date: '2024-03-01', holding: 'The rule covers bins.', secondary: 'Digest: bins are discussed.' },
  ],
  citations: [{ opinionId: 'opinion-c', citation: 'Toy Reports C' }, ...Array.from({ length: 2 }, () => ({ opinionId: 'opinion-a', citation: 'Toy Reports A' }))],
  treatments: [
    { target: 'opinion-a', date: '2025-03-01', type: 'vacatur', text: 'The opinion in docket A is vacated.' },
    { target: 'opinion-b', date: '2025-05-01', type: 'vacatur', text: 'The opinion in docket B is vacated.' },
    { target: 'opinion-c', date: '2025-02-01', type: 'vacatur', text: '' },
  ],
});
const authority = () => audit.authorityMap(legal, scope.date);
function authorityConsolidated(report) {
  const [a, b, c, d] = report.rows;
  assert.deepEqual(report.rows.map(row => [row.docket.id, row.docket.opinionId, row.availability]), [
    ['docket-a', 'opinion-a', 'held'], ['docket-b', 'opinion-b', 'held'],
    ['docket-c', 'opinion-c', 'held'], ['docket-d', 'opinion-d', 'unavailable'],
  ]);
  assert.deepEqual(report.rows.slice(0, 3).map(row => row.jurisdiction), ['Toy Coast', 'Toy Coast', 'Toy Hills']);
  exact(a.holding, 'opinion-a', legal, 'The desk rule applies to trays.', 'The desk rule applies to trays.', '/opinions/0/holding');
  assert.deepEqual([a.treatment, a.vacaturs[0].date, b.treatment, c.treatment, d.treatment], ['vacated', '2025-03-01', 'unknown', 'unknown', 'unknown']);
  exact(a.vacaturs[0].evidence, 'toy-coast-authorities', legal, 'The opinion in docket A is vacated.', 'The opinion in docket A is vacated.', '/treatments/0/text');
}
test('F2 docket original held-input subset: join by ID, dedupe citations, retain missing and unknown', () => {
  const [a, b, c, d] = authority().rows;
  assert.deepEqual([a.docket.id, a.holding.source, a.citations], ['docket-a', 'opinion-a', ['Toy Reports A']]);
  assert.deepEqual([b.relationship, c.relationship, d.availability, d.treatment], ['same-jurisdiction', 'persuasive', 'unavailable', 'unknown']);
  assert.equal(c.treatment, 'unknown');
});
test('F2 docket consolidated: ID joins, holding, jurisdiction, documented vacatur and unknown treatment', () => authorityConsolidated(authority()));
test('F2 dated authority original: three courts, controlling court, dated exclusion and separate secondary summary', () => {
  const report = authority();
  const [a] = report.rows;
  assert.deepEqual(report.rows.slice(0, 3).map(row => row.court), ['toy-coast-high', 'toy-coast-trial', 'toy-hills-high']);
  assert.equal(report.controllingCourt, 'toy-coast-high');
  assert.deepEqual([a.relationship, a.authorityUse], ['controlling-court', 'unusable-as-of']);
  assert.equal(audit.authorityMap(legal, '2025-02-28').rows[0].treatment, 'unknown');
  assert.equal(a.holding.locator, '/opinions/0/holding');
  exact(a.secondary, 'opinion-a', legal, 'Digest: trays are discussed.', 'Digest: trays are discussed.', '/opinions/0/secondary');
});
test('F2 dated authority consolidated: ID joins, holding, jurisdiction, documented vacatur and unknown treatment', () => authorityConsolidated(authority()));

const fact = 'Four trays were checked.';
const context = 'The log lists checks for the morning shift only.';
const tally = freeze({ id: 'toy-tray-tally', observations: [{ topic: 'tray-check', field: 'fact', text: fact }] });
const log = freeze({ id: 'toy-desk-log', observations: [
  { topic: 'tray-check', field: 'context', text: context }, { topic: 'bin-check', field: 'denominator', text: 'Three bins.' },
] });
const tentative = 'The count may omit checks on other shifts.';
const brief = () => audit.heldBrief([tally, log], { topic: 'tray-check', tentative });
test('F2 brief original: held facts, tentative inference and missing denominator', () => {
  const result = brief();
  assert.equal(result.facts.length, 1);
  assert.equal(result.facts[0].kind, 'direct-fact');
  exact(result.facts[0].evidence, 'toy-tray-tally', tally, fact, fact, '/observations/0/text');
  assert.deepEqual([result.inference.kind, result.inference.text, result.denominator.status], ['tentative-inference', tentative, 'unknown']);
});
test('F2 brief consolidated: cite both held sources, no denominator evidence and no external verification', () => {
  const result = brief();
  const [a, b] = result.inference.basis;
  assert.equal(result.inference.kind, 'tentative-inference');
  assert.deepEqual(result.facts.map(f => f.evidence), [a]);
  exact(a, 'toy-tray-tally', tally, fact, fact, '/observations/0/text');
  exact(b, 'toy-desk-log', log, context, context, '/observations/0/text');
  assert.deepEqual(result.denominator, { status: 'unknown', evidence: [] });
  assert.equal(result.externalVerification, 'not-run');
});
