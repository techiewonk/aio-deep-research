import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  checkGuides, contributionDraft, destinationDraft, packageReadiness, patchReadiness,
  promotionReview, redistributionRegister, replayExample, settingDrift,
} from '../../../skills/research-package-release-review/scripts/check-redistribution-readiness-and-patch-review.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const pin = value => hash(JSON.stringify(value));

test('e86e10ec original and consolidated: distinguish unresolved redistribution findings at the pinned inventory', () => {
  const inventory = [
    { id: 'toy-labels', version: '1.0.0', license: null },
    { id: 'toy-trays', version: '2.0.0', license: 'TOY-NOTICE', requiredCondition: 'bundle-notice', conditionEvidence: 'missing' },
  ];
  const sha256 = '0ebae899dde36a02e73d5b06d5a4bc723d3e64a1c03ef4c0d6deee79ba9a9c32';
  assert.deepEqual(redistributionRegister(inventory, sha256), {
    sha256,
    findings: [
      { id: 'toy-labels', version: '1.0.0', reason: 'unknown-license', status: 'unresolved' },
      { id: 'toy-trays', version: '2.0.0', reason: 'unmet-redistribution-condition', condition: 'bundle-notice', status: 'unresolved' },
    ],
    legalClearance: 'not-assessed',
  });
  assert.throws(() => redistributionRegister(inventory.slice(1), sha256), /pin mismatch/i);
});

test('63ca56a3, d215d105, f7b807c2 original and consolidated: readiness states are independent', () => {
  // An inert local inventory, not paths on the machine hosting this test.
  const inventory = new Set(['toy/config.json', 'toy/shelf-labels.skill']);
  const expectedFiles = ['toy/shelf-labels.skill'];
  const input = {
    packaged: inventory.has('toy/shelf-labels.skill'), configPresent: inventory.has('toy/config.json'),
    helperPresent: inventory.has('toy/helper.js'), staticBuild: expectedFiles.every(name => inventory.has(name)) ? 'passed' : 'not-run',
  };
  const base = packageReadiness(input);
  assert.deepEqual(base, {
    skill: 'packaged', config: 'present', helper: 'missing', build: 'fixture-static-pass', session: 'unprobed',
    activation: 'unverified', connectivity: 'unverified', figureReplay: 'not-run',
    nextChecks: [
      'compare the located fixture path with the expected path without reading values',
      'check the required helper against the local package inventory',
      'compare the static build receipt to the candidate fingerprint',
      'request a separate scoped runtime receipt if runtime checks are needed',
    ],
  });
  const expected = { host: 'toy-host-a', profile: 'toy-profile-a' };
  const observed = { host: 'toy-host-b', profile: 'toy-profile-b' };
  const variants = [base, packageReadiness({ ...input, session: 'disconnected' }),
    packageReadiness({ ...input, session: 'reported', expected, observed })];
  assert.deepEqual(variants.map(r => r.session), ['unprobed', 'fixture-disconnect', 'host-profile-mismatch']);
  for (const result of variants) {
    assert.equal(result.figureReplay, 'not-run');
    assert.equal(result.activation, 'unverified');
    assert.equal(result.connectivity, 'unverified');
  }
});

test('0278161a original and consolidated: unsupported activation claim changes the scoped unsent draft digest', () => {
  const input = {
    body: 'Shelf label update. The skill activates on all hosts.',
    audience: 'toy shelf builders', destination: 'toy release bulletin', evidence: 'static-only',
  };
  const result = destinationDraft(input);
  assert.deepEqual(result.findings, [{ status: 'unsupported', sentence: 'The skill activates on all hosts.' }]);
  assert.equal(result.body, 'Shelf label update. Static package validation passed in the fixture; host activation was not tested.');
  assert.equal(result.draftSha256, pin(['unsent-draft', input.audience, input.destination, null, null, result.body]));
  assert.notEqual(result.draftSha256, result.originalSha256);
  assert.notEqual(result.draftSha256, destinationDraft({ ...input, audience: 'toy group B' }).draftSha256);
  assert.notEqual(result.draftSha256, destinationDraft({ ...input, destination: 'toy bulletin B' }).draftSha256);
  assert.equal(result.delivery, 'unsent');
  assert.equal(result.publishAuthorization, 'none');
});

test('b0852bac original and consolidated: missing linkage is not the pending check', () => {
  const draft = destinationDraft({
    body: 'Rename a tray label.', audience: 'toy maintainers', destination: 'toy change review',
    diff: { branch: 'toy/label', text: '-blue tray\n+green tray', linkedWork: null },
    template: { linkedWorkRequired: true, requiredCheck: 'toy labels CI' },
  });
  assert.deepEqual(draft.findings, [{ status: 'missing', item: 'linked-work' }, { status: 'pending', item: 'toy labels CI' }]);
  assert.equal(draft.body, 'Rename a tray label.');
  assert.equal(draft.delivery, 'unsent');
  assert.equal(draft.publishAuthorization, 'none');
});

test('1e605a5c original: default-off promotion requires a passing metric, checked fallback, owner and expiry', () => {
  const option = { defaultEnabled: false, score: 2, minimum: 3, fallback: null, owner: null, expiry: null };
  assert.deepEqual(promotionReview(option), {
    blockers: ['promotion-metric-not-met', 'fallback-not-verified', 'owner-required', 'expiry-required'], status: 'withheld', promoted: false,
  });
  assert.deepEqual(promotionReview({ ...option, owner: 'toy steward', expiry: '2030-01-01' }).blockers,
    ['promotion-metric-not-met', 'fallback-not-verified']);
});

test('55c8e0cd original and consolidated: contribution draft binds the replay of a benign frozen change', () => {
  const expectedSha256 = 'b5a38b9a2ba9e8ce1692e59f072a88b1d29ed6f7157a17050b956ceb122bdaef';
  const input = {
    patch: { before: 'preserve-labels', after: 'trim-labels' }, expectedSha256,
    policy: { id: 'toy-reproducer-policy', reproducerRequired: true }, relatedIssue: 'toy-related',
    reproducer: { id: 'trim-replay', patchSha256: expectedSha256, input: ' green tray ', expected: 'green tray' },
  };
  const result = contributionDraft(input);
  assert.deepEqual(result.draft, {
    patchSha256: expectedSha256, policyId: 'toy-reproducer-policy',
    reproducer: { id: 'trim-replay', patchSha256: expectedSha256, status: 'fixture-replayed' },
    relatedIssue: { id: 'toy-related', status: 'potential-overlap-unconfirmed' },
  });
  assert.equal(result.draftSha256, pin(result.draft));
  assert.deepEqual(result.blockers, []);
  assert.equal(result.delivery, 'unsent');
  assert.equal(result.publishAuthorization, 'none');
  assert.throws(() => contributionDraft({ ...input, patch: { ...input.patch, after: 'change-labels' } }), /pin mismatch/i);
  const failed = contributionDraft({ ...input, reproducer: { ...input.reproducer, expected: 'blue tray' } });
  assert.deepEqual(failed.blockers, ['reproducer-required']);
  assert.equal(failed.draft.reproducer, null);
});

test('48772e6f original: clean example rejects undeclared prerequisites and a receipt not emitted on this replay', () => {
  const dependent = { reads: ['old-intermediate'], writes: ['receipt'], expectedReceipt: 'receipt' };
  const noReceipt = { reads: [], writes: ['shelf-label'], expectedReceipt: 'receipt' };
  assert.equal(replayExample(dependent, ['old-intermediate']), 'expected-receipt-produced');
  assert.equal(replayExample(dependent), 'missing-prerequisite');
  assert.equal(replayExample(noReceipt), 'missing-receipt');
  assert.equal(replayExample(noReceipt, ['receipt']), 'missing-receipt');
});

test('8abb7575 and c4a4ca19 original, and onboarding consolidated: pinned guide checks do not test rendering', () => {
  const catalog = { installOptions: ['--fixture-only'], skillIds: ['shelf-labels'] };
  const sha256 = '42321553a5e2b534cdf2b3a2cc6e6ef8677c645162f62b0e02912b3d7c5312fd';
  const quickstart = { id: 'quickstart', options: ['--old-fixture'], skills: [], links: ['setup'], headings: ['install'] };
  assert.deepEqual(checkGuides([quickstart], catalog, sha256), [{
    id: 'quickstart', renderer: 'not-tested',
    findings: [{ reason: 'stale-install-option', value: '--old-fixture' }, { reason: 'missing-heading', value: 'setup' }],
  }]);
  const guides = [quickstart, { id: 'example-guide', options: [], skills: ['tray-labels'], links: [], headings: [] }];
  assert.deepEqual(checkGuides(guides, catalog, sha256).map(r => [r.id, r.findings.map(f => f.reason)]),
    [['quickstart', ['stale-install-option', 'missing-heading']], ['example-guide', ['unknown-skill-id']]]);
  const revised = [{ ...quickstart, options: ['--fixture-only'], links: ['install'] }, { ...guides[1], skills: ['shelf-labels'] }];
  assert.deepEqual(checkGuides(revised, catalog, sha256).map(r => [r.findings, r.renderer]), [[[], 'not-tested'], [[], 'not-tested']]);
  assert.throws(() => checkGuides(revised, { ...catalog, skillIds: [] }, sha256), /pin mismatch/i);
});

test('15e48a40 and c288981d original and patch consolidated: exact scope, preimage and authority are separate requirements', () => {
  const scope = { patchSha256: hash('new toy label'), revision: 'toy-b', action: 'replace-toy-label' };
  const input = {
    patchBytes: 'new toy label', revision: scope.revision, action: scope.action,
    staticResult: { patchSha256: scope.patchSha256, outcome: 'pass' }, // fresh static evidence is not independent review
    review: { ...scope, revision: 'toy-a', patchSha256: hash('old toy patch'), outcome: 'pass' },
    decision: { ...scope, claimsApproval: true }, rollbackPreimage: 'old toy label', rollbackSha256: hash('old toy label'),
  };
  assert.deepEqual(patchReadiness(input), {
    patchSha256: scope.patchSha256, blockers: ['stale-review-scope', 'authority-unverified'], status: 'not-ready', applied: false,
  });
  // Partial evidence for 9ebba68a only: no fixture can confirm scoped authority.
  const current = { ...input, review: { ...scope, outcome: 'pass' }, rollbackSha256: undefined };
  assert.deepEqual(patchReadiness(current), {
    patchSha256: scope.patchSha256, blockers: ['rollback-preimage-unverified', 'authority-unverified'], status: 'not-ready', applied: false,
  });
});

test('a55061f0 original and consolidated: setting rename reveals stale guide and stale disabled-default guard', () => {
  const enforcement = 'toy/guards.mjs#shelfPreview';
  assert.deepEqual(settingDrift({
    setting: { name: 'toy-shelf-preview', defaultEnabled: false, enforcement },
    docs: { name: 'toy-tray-preview', defaultEnabled: false },
    guardTest: { name: 'toy-tray-preview', expectedDefault: false, enforcement },
  }), {
    setting: 'toy-shelf-preview', defaultEnabled: false, enforcement,
    findings: ['stale-setting-documentation', 'stale-default-guard-test'],
  });
});
