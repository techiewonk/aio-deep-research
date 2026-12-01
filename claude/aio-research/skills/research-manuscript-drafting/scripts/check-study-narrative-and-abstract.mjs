import { createHash } from 'node:crypto';
import { audit } from './check-evidence-linked-abstract-replay.mjs';

export const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');

// These functions replay declared links and exact excerpts, not inferences from prose.
export function reviewTransition(studies, { first, followUp, ruledOut }) {
  const prior = studies.find(row => row.id === first);
  const next = studies.find(row => row.id === followUp);
  if (!prior || !next || prior.id === next.id || next.motivation.result !== prior.locator) {
    return { findings: [{ code: 'missing-rationale-link' }], replacement: null };
  }
  const findings = next.testedRivals.includes(ruledOut) ? [] : [{ code: 'rival-untested', rival: ruledOut }];
  return { findings, replacement: {
    from: prior.locator, observation: prior.observation, to: next.locator, rationale: next.motivation.question,
  } };
}

export function reviewDiscussion(evidence, draft) {
  const findings = [];
  const crosswalk = evidence.results.map(result => {
    const row = draft.results.find(item => item.locator === result.locator);
    if (!row) findings.push({ code: 'omitted-result', locator: result.locator });
    for (const prior of result.priorWork) {
      if (!row?.priorLocators.includes(prior.locator)) findings.push({ code: 'missing-prior-link', locator: result.locator, prior: prior.locator });
    }
    if (row?.designLimit !== result.designLimit) findings.push({ code: 'missing-design-limit', locator: result.locator });
    return { ...result };
  });
  if (draft.mechanism.as === 'conclusion' && !evidence.measuredMechanisms.includes(draft.mechanism.id)) {
    findings.push({ code: 'mechanism-not-measured', id: draft.mechanism.id });
  }
  const hypothesis = evidence.measuredMechanisms.includes(draft.mechanism.id) ? null : draft.mechanism.text;
  const followUp = evidence.testedPredictions.includes(draft.prediction.id) ? null : draft.prediction.text;
  if (followUp !== null && draft.prediction.as !== 'follow-up') findings.push({ code: 'prediction-not-tested', id: draft.prediction.id });
  return { findings, crosswalk, hypothesis, followUp };
}

export function reviewAbstract({ source, profile, draft, title, metadata, components, pins }) {
  const surface = audit(source, profile, draft);
  const findings = [...surface.findings];
  if (profile.requireReady) {
    for (const [name, role] of [['Method', 'method'], ['Experiments', 'result']]) {
      const component = components?.[name];
      if (component?.state !== 'complete') findings.push({ code: 'component-unresolved', name });
      // Revision matching alone is not proof that the supplied text or result is correct.
      if (typeof component?.text !== 'string' || pins?.[name] !== digest(component.text)) {
        findings.push({ code: 'component-pin-mismatch', name });
        continue;
      }
      const lines = component.text.split(/\r?\n/u);
      for (const row of source.passages.filter(row => row.required && row.role === role)) {
        if (typeof row[profile.language] !== 'string' || !lines.includes(row[profile.language])) {
          findings.push({ code: 'component-excerpt-missing', name, locator: row.locator });
        }
      }
    }
  }
  if (profile.noCitations) {
    // The fictional venue recognizes only these literal marker forms.
    const marker = /\[@[^\]\n]+\]|\[\d+\]|\\cite\{[^}\n]+\}/u;
    for (const section of draft) {
      for (const row of section.excerpts) {
        if (marker.test(row.text)) findings.push({ code: 'venue-citation-prohibited', locator: row.locator });
      }
    }
  }
  if (metadata && title !== metadata.title) findings.push({ code: 'title-not-aligned' });
  return { ...surface, pass: findings.length === 0, findings, proposal: metadata ?? null };
}
