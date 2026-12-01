import { checkStoryboard, parsePinnedRecord } from './pinned-storyboard.mjs';

const read = pin => parsePinnedRecord(pin?.bytes, pin?.sha256);
const need = (ok, message) => { if (!ok) throw new Error(message); };
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 128 &&
  !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const locator = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}:[1-9][0-9]{0,3}$/.test(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const disclosure = 'Conceptual illustration — not empirical imagery';

function shape(record, fields) {
  need(record && typeof record === 'object' && !Array.isArray(record) &&
    Object.keys(record).length === fields.length && fields.every(key => Object.hasOwn(record, key)),
  'Unexpected record fields.');
}

function readGraph(record) {
  need(Array.isArray(record.components) && record.components.length >= 1 && record.components.length <= 16 &&
    Array.isArray(record.edges) && record.edges.length <= 32, 'Invalid graph size.');
  const components = new Map();
  for (const component of record.components) {
    shape(component, ['id', 'label']);
    need(id(component.id) && text(component.label) && !components.has(component.id), 'Invalid or duplicate component.');
    components.set(component.id, component.label);
  }
  const edges = new Map();
  for (const edge of record.edges) {
    shape(edge, ['from', 'to', 'directed']);
    const { from, to, directed } = edge;
    need(components.has(from) && components.has(to) && from !== to && typeof directed === 'boolean', 'Invalid edge.');
    const endpoints = directed ? [from, to] : [from, to].sort();
    const key = JSON.stringify([directed, ...endpoints]);
    need(!edges.has(key), 'Duplicate edge.');
    edges.set(key, edge);
  }
  return { components, edges };
}

export function checkConceptFidelity({ referencePin, exportPin }) {
  const reference = read(referencePin);
  const exported = read(exportPin);
  shape(reference, ['kind', 'revision', 'components', 'edges']);
  shape(exported, ['kind', 'referenceSha256', 'disclosure', 'components', 'edges']);
  need(reference.kind === 'fixture-concept-reference' && id(reference.revision) &&
    exported.kind === 'fixture-concept-export' && exported.referenceSha256 === referencePin.sha256, 'Invalid reference binding.');
  const expected = readGraph(reference);
  const actual = readGraph(exported);
  const issues = [];
  for (const [component, label] of actual.components) {
    if (!expected.components.has(component)) issues.push({ code: 'invented-component', component, label });
    else if (expected.components.get(component) !== label) {
      issues.push({ code: 'altered-label', component, expected: expected.components.get(component), actual: label });
    }
  }
  for (const [component, label] of expected.components) {
    if (!actual.components.has(component)) issues.push({ code: 'missing-component', component, label });
  }
  for (const [key, edge] of actual.edges) {
    if (!expected.edges.has(key)) issues.push({ code: 'invented-edge', ...edge });
  }
  for (const [key, edge] of expected.edges) {
    if (!actual.edges.has(key)) issues.push({ code: 'missing-edge', ...edge });
  }
  const disclosureMatches = exported.disclosure === disclosure;
  if (!disclosureMatches) issues.push({ code: 'incorrect-disclosure' });
  return { referenceRevision: reference.revision, referenceSha256: referencePin.sha256,
    exportSha256: exportPin.sha256, disclosureMatches, disposition: issues.length ? 'rejected' : 'fixture-match', issues };
}

export function checkConceptStoryboard({ planPin, sourcePins, clearancePin }) {
  const plan = read(planPin);
  const clearance = read(clearancePin);
  need(plan?.kind === 'fixture-concept-storyboard' && [45, 90].includes(plan.duration), 'Invalid storyboard budget.');
  need(clearance?.kind === 'fixture-scene-clearance' && Array.isArray(clearance.assets) &&
    clearance.assets.length <= 16, 'Invalid clearance list.');
  const assets = new Map();
  for (const asset of clearance.assets) {
    shape(asset, ['sha256', 'locator', 'status']);
    need(digest(asset.sha256) && locator(asset.locator) && ['cleared', 'held'].includes(asset.status) &&
      !assets.has(asset.sha256), 'Invalid or duplicate asset clearance.');
    assets.set(asset.sha256, asset);
  }
  const base = checkStoryboard({ planPin, sourcePins });
  const cues = plan.scenes.map(scene => ({ ...scene, scene: scene.id }));
  const byScene = new Map(cues.map(cue => [cue.scene, cue]));
  const issues = base.issues.map(issue => ({ ...issue, at: byScene.get(issue.scene).from }));
  let end = 0;
  for (const cue of cues) {
    const { scene, from, to, narration, caption, visual } = cue;
    if (from !== end) issues.push({ code: 'scene-gap', scene, at: end });
    end = to;
    if (caption?.from !== from || caption?.to !== to) issues.push({ code: 'caption-coverage', scene, at: from });
    if (caption?.text !== narration?.text) issues.push({ code: 'caption-narration-mismatch', scene, at: from });
    if (!locator(visual?.locator)) issues.push({ code: 'missing-visual-locator', scene, at: from });
    const asset = assets.get(visual?.assetSha256);
    if (!asset || asset.status !== 'cleared' || asset.locator !== visual.locator) {
      issues.push({ code: 'uncleared-scene-asset', scene, at: from });
    }
  }
  if (end !== plan.duration) issues.push({ code: 'duration-mismatch', expected: plan.duration, actual: end });
  return { planSha256: base.planSha256, sourceSha256: base.sourceSha256, clearanceSha256: clearancePin.sha256,
    timing: base.timing, duration: end, cues, disposition: issues.length ? 'rejected' : 'fixture-checks-clear', issues };
}

// This revision handoff is for one narration/caption correction, not a recut.
export function retainCueCorrection({ draftPin, revisedPin, sourcePins, clearancePin, sceneId }) {
  const draft = checkConceptStoryboard({ planPin: draftPin, sourcePins, clearancePin });
  const revised = checkConceptStoryboard({ planPin: revisedPin, sourcePins, clearancePin });
  const before = draft.cues.find(cue => cue.scene === sceneId);
  const after = revised.cues.find(cue => cue.scene === sceneId);
  const stable = ({ narration, caption, ...rest }) => rest;
  const finding = draft.issues.find(issue => issue.scene === sceneId && issue.code === 'unsupported-narration');
  need(read(revisedPin).revisesSha256 === draftPin.sha256 && finding && before && after &&
    draft.duration === revised.duration && revised.disposition === 'fixture-checks-clear' &&
    same(stable(before), stable(after)) && before.narration?.text !== after.narration?.text &&
    same(draft.cues.filter(c => c.scene !== sceneId), revised.cues.filter(c => c.scene !== sceneId)),
  'Expected a linked, supported cue correction with unchanged scene timing, visuals, and other cues.');
  return { draftSha256: draftPin.sha256, revisedSha256: revisedPin.sha256, draftDisposition: draft.disposition,
    finding, before, after, revised };
}
