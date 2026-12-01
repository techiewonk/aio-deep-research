import { createHash } from 'node:crypto';

const hash = value => createHash('sha256').update(value).digest('hex');
const pin = value => hash(JSON.stringify(value));

export function redistributionRegister(inventory, expectedSha256) {
  const sha256 = pin(inventory);
  if (sha256 !== expectedSha256) throw new Error('Inventory pin mismatch');
  return {
    sha256,
    findings: inventory.flatMap(({ id, version, license, requiredCondition, conditionEvidence }) => {
      const findings = [];
      if (!license) findings.push({ id, version, reason: 'unknown-license', status: 'unresolved' });
      if (requiredCondition && conditionEvidence !== 'met') findings.push({
        id, version, reason: 'unmet-redistribution-condition', condition: requiredCondition, status: 'unresolved',
      });
      return findings;
    }),
    legalClearance: 'not-assessed',
  };
}

export function packageReadiness({ packaged, configPresent, helperPresent, staticBuild, session, expected, observed }) {
  let sessionStatus = 'unprobed';
  if (session === 'disconnected') sessionStatus = 'fixture-disconnect';
  if (session === 'reported' && expected && observed &&
      (expected.host !== observed.host || expected.profile !== observed.profile)) sessionStatus = 'host-profile-mismatch';
  const checks = [];
  if (configPresent) checks.push('compare the located fixture path with the expected path without reading values');
  if (!helperPresent) checks.push('check the required helper against the local package inventory');
  if (staticBuild === 'passed') checks.push('compare the static build receipt to the candidate fingerprint');
  if (sessionStatus === 'host-profile-mismatch') checks.push('compare the supplied host and profile identifiers');
  else checks.push('request a separate scoped runtime receipt if runtime checks are needed');
  return {
    skill: packaged ? 'packaged' : 'not-shown',
    config: configPresent ? 'present' : 'not-shown',
    helper: helperPresent ? 'present' : 'missing',
    build: staticBuild === 'passed' ? 'fixture-static-pass' : 'not-validated',
    session: sessionStatus,
    activation: 'unverified', connectivity: 'unverified', figureReplay: 'not-run', nextChecks: checks,
  };
}

export function destinationDraft({ body, audience, destination, evidence, diff, template }) {
  const findings = [];
  const sentence = 'The skill activates on all hosts.';
  let revised = body;
  if (evidence === 'static-only' && body.includes(sentence)) {
    findings.push({ status: 'unsupported', sentence });
    revised = body.replaceAll(sentence, 'Static package validation passed in the fixture; host activation was not tested.');
  }
  if (template?.linkedWorkRequired && !diff?.linkedWork) findings.push({ status: 'missing', item: 'linked-work' });
  if (template?.requiredCheck) findings.push({ status: 'pending', item: template.requiredCheck });
  const scope = [audience, destination, diff ?? null, template ?? null];
  const digest = text => pin(['unsent-draft', ...scope, text]);
  return {
    body: revised, audience, destination, findings,
    originalSha256: digest(body), draftSha256: digest(revised), delivery: 'unsent', publishAuthorization: 'none',
  };
}

export function promotionReview({ defaultEnabled, score, minimum, fallback, owner, expiry }) {
  const blockers = [];
  if (defaultEnabled !== false) blockers.push('not-default-off');
  if (!Number.isFinite(score) || !Number.isFinite(minimum) || score < minimum) blockers.push('promotion-metric-not-met');
  if (fallback !== 'fixture-checked') blockers.push('fallback-not-verified');
  if (!owner) blockers.push('owner-required');
  if (!expiry) blockers.push('expiry-required');
  return { blockers, status: blockers.length ? 'withheld' : 'fixture-conditions-met', promoted: false };
}

// The sample change concerns only whitespace in fictional shelf labels.
export function shelfLabel(text, revision) {
  return revision === 'trim-labels' ? text.trim() : text;
}

export function contributionDraft({ patch, expectedSha256, policy, reproducer, relatedIssue }) {
  const patchSha256 = pin(patch);
  if (patchSha256 !== expectedSha256) throw new Error('Patch pin mismatch');
  const reproduced = patch.before === 'preserve-labels' && patch.after === 'trim-labels' &&
    reproducer.patchSha256 === patchSha256 &&
    shelfLabel(reproducer.input, patch.before) !== reproducer.expected &&
    shelfLabel(reproducer.input, patch.after) === reproducer.expected;
  const evidence = reproduced ? { id: reproducer.id, patchSha256, status: 'fixture-replayed' } : null;
  const draft = {
    patchSha256, policyId: policy.id, reproducer: evidence,
    relatedIssue: relatedIssue ? { id: relatedIssue, status: 'potential-overlap-unconfirmed' } : null,
  };
  return {
    draft, draftSha256: pin(draft), blockers: policy.reproducerRequired && !evidence ? ['reproducer-required'] : [],
    delivery: 'unsent', publishAuthorization: 'none',
  };
}

export function replayExample({ reads, writes, expectedReceipt }, initial = []) {
  const state = new Set(initial);
  if (reads.some(key => !state.has(key))) return 'missing-prerequisite';
  state.delete(expectedReceipt); // A leftover receipt is not proof this run emitted one.
  for (const key of writes) state.add(key);
  return state.has(expectedReceipt) ? 'expected-receipt-produced' : 'missing-receipt';
}

export function checkGuides(documents, catalog, expectedSha256) {
  if (pin(catalog) !== expectedSha256) throw new Error('Catalog pin mismatch');
  return documents.map(doc => {
    const findings = [];
    for (const option of doc.options) if (!catalog.installOptions.includes(option)) findings.push({ reason: 'stale-install-option', value: option });
    for (const id of doc.skills) if (!catalog.skillIds.includes(id)) findings.push({ reason: 'unknown-skill-id', value: id });
    for (const anchor of doc.links) if (!doc.headings.includes(anchor)) findings.push({ reason: 'missing-heading', value: anchor });
    return { id: doc.id, findings, renderer: 'not-tested' };
  });
}

export function patchReadiness({ patchBytes, revision, action, review, decision, rollbackPreimage, rollbackSha256 }) {
  const patchSha256 = hash(patchBytes);
  const sameScope = record => record?.patchSha256 === patchSha256 && record.revision === revision && record.action === action;
  const blockers = [];
  if (!sameScope(review)) blockers.push('stale-review-scope');
  else if (review.outcome !== 'pass') blockers.push('review-not-passed');
  if (!sameScope(decision)) blockers.push('decision-scope-unmatched');
  if (typeof rollbackPreimage !== 'string' || hash(rollbackPreimage) !== rollbackSha256) blockers.push('rollback-preimage-unverified');
  // Matching fixture metadata cannot establish authority, regardless of its contents.
  blockers.push('authority-unverified');
  return { patchSha256, blockers, status: 'not-ready', applied: false };
}

export function settingDrift({ setting, docs, guardTest }) {
  const findings = [];
  if (docs.name !== setting.name || docs.defaultEnabled !== setting.defaultEnabled) findings.push('stale-setting-documentation');
  if (guardTest.name !== setting.name || guardTest.expectedDefault !== setting.defaultEnabled || guardTest.enforcement !== setting.enforcement) {
    findings.push('stale-default-guard-test');
  }
  return { setting: setting.name, defaultEnabled: setting.defaultEnabled, enforcement: setting.enforcement, findings };
}
