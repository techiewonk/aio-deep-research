import { createHash } from 'node:crypto';
import { replayScreening } from './check-criterion-linked-screening-replay.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => sha(JSON.stringify(value));
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const valid = (condition, message) => { if (!condition) throw new Error(message); };
const list = value => Array.isArray(value) && value.length <= 10000;
const unique = values => new Set(values).size === values.length;
const statuses = ['include', 'exclude', 'pending'];

export function eligibilityReceipt(input, frozenPrecedenceSha256) {
  const { protocol, precedence } = input;
  const replay = replayScreening(input);
  const ids = protocol.criteria.map(row => row.id);
  valid(list(precedence) && precedence.length === ids.length && unique(precedence) &&
    precedence.every(key => ids.includes(key)), 'Expected a precedence permutation of the protocol criteria.');
  valid(digest([protocol.revision, precedence]) === frozenPrecedenceSha256, 'Frozen precedence mismatch.');
  return { ...replay, frozenPrecedenceSha256, reports: replay.reports.map(row => {
    const observedReasons = row.eligibility.assessments.filter(item => item.judgment === 'not-met');
    return { ...row, observedReasons, primaryReason: row.eligibility.decision === 'exclude'
      ? precedence.find(key => observedReasons.some(item => item.criterionId === key)) : null };
  }) };
}

export function mergeScreeningShards(manifest, shards, frozenManifestSha256) {
  valid(manifest?.schemaVersion === 1 && id(manifest.protocolRevision) &&
    ['title-abstract', 'full-text'].includes(manifest.stage) && list(manifest.records) && manifest.records.length &&
    manifest.records.every(row => id(row?.id) && id(row.sourceRevision)) && unique(manifest.records.map(row => row.id)),
    'Expected a versioned manifest with distinct record IDs and revisions.');
  valid(digest(manifest) === frozenManifestSha256, 'Frozen manifest mismatch.');
  valid(list(shards) && shards.length && shards.every(shard => id(shard?.id) && list(shard.records) &&
    shard.protocolRevision === manifest.protocolRevision && shard.stage === manifest.stage) &&
    unique(shards.map(shard => shard.id)), 'Expected distinct shards in the manifest context.');
  valid(shards.reduce((count, shard) => count + shard.records.length, 0) <= 20000, 'Too many assignments across shards.');
  const expected = new Map(manifest.records.map(row => [row.id, row.sourceRevision]));
  const assignments = new Map();
  const issues = [];
  for (const shard of shards) for (const row of shard.records) {
    valid(id(row?.id) && id(row.sourceRevision), 'Invalid shard record.');
    if (!expected.has(row.id)) {
      issues.push({ code: 'unexpected', id: row.id, shardId: shard.id });
      continue;
    }
    if (!assignments.has(row.id)) assignments.set(row.id, []);
    assignments.get(row.id).push({ row, shardId: shard.id });
    if (row.sourceRevision !== expected.get(row.id)) issues.push({ code: 'stale-source', id: row.id, shardId: shard.id });
  }
  const records = [];
  for (const [key, revision] of expected) {
    const entries = assignments.get(key) ?? [];
    if (!entries.length) issues.push({ code: 'omitted', id: key });
    else if (entries.length > 1) issues.push({ code: 'duplicate-assignment', id: key, shardIds: entries.map(entry => entry.shardId) });
    else if (entries[0].row.sourceRevision === revision) records.push(structuredClone(entries[0].row));
  }
  const worklist = records.length ? { schemaVersion: 1, kind: 'dual-screening-worklist',
    protocolRevision: manifest.protocolRevision, stage: manifest.stage, records } : null;
  // Partial replays can surface conflicts, but only complete coverage may proceed to the ledger.
  return { frozenManifestSha256, issues, worklist, ledgerEligibleWorklist: issues.length ? null : worklist };
}

function snapshot(bytes, sourceClass) {
  valid(Buffer.isBuffer(bytes) && bytes.length <= 2 * 1024 * 1024, 'Expected bounded UTF-8 snapshot bytes.');
  const ledger = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const { asOf, protocolRevision, records, denominators } = ledger;
  valid(ledger.schemaVersion === 1 && id(protocolRevision) && typeof asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asOf) &&
    Number.isFinite(Date.parse(asOf)) && new Date(asOf).toISOString().slice(0, 10) === asOf && list(records) &&
    unique(records.map(row => row?.id)) && records.every(row => id(row?.id) && id(row.sourceClass) && statuses.includes(row.status)),
    'Invalid dated intake ledger.');
  const declared = denominators && Object.hasOwn(denominators, sourceClass) ? denominators[sourceClass] : null;
  valid(declared && statuses.every(status => Number.isSafeInteger(declared[status]) && declared[status] >= 0),
    'Expected declared denominators for every selected status.');
  const selected = records.filter(row => row.sourceClass === sourceClass);
  const counts = Object.fromEntries(statuses.map(status => [status, selected.filter(row => row.status === status).length]));
  return { asOf, protocolRevision, ledgerSha256: sha(bytes), sourceClass, selected: selected.length,
    unselected: records.length - selected.length, total: records.length, counts,
    overDenominator: statuses.filter(status => counts[status] > declared[status])
      .map(status => ({ status, count: counts[status], denominator: declared[status] })) };
}

export function compareCoverage(first, second, sourceClass) {
  valid(id(sourceClass), 'Invalid source class.');
  const snapshots = [snapshot(first, sourceClass), snapshot(second, sourceClass)];
  valid(snapshots[0].asOf !== snapshots[1].asOf && snapshots[0].protocolRevision === snapshots[1].protocolRevision,
    'Expected distinct snapshot dates under one protocol.');
  const latest = snapshots[0].asOf > snapshots[1].asOf ? snapshots[0].asOf : snapshots[1].asOf;
  return snapshots.map(row => ({ ...row, stale: row.asOf !== latest }));
}

const text = value => typeof value === 'string' && value.length <= 1024 && Boolean(value.trim());
const sameSet = (ids, expected) => list(ids) && unique(ids) && ids.length === expected.size && ids.every(key => expected.has(key));

// Pass the receipt from actually running check-search-handoff.mjs on handoffBytes.
// The digest checks correspondence, not the authenticity of the receipt or any appraisal.
export function reconcileReporting(handoffBytes, checkedHandoff, crosswalk) {
  valid(Buffer.isBuffer(handoffBytes) && handoffBytes.length <= 1024 * 1024, 'Expected bounded handoff bytes.');
  const handoffSha256 = sha(handoffBytes);
  const handoff = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(handoffBytes));
  valid(checkedHandoff?.schemaVersion === 1 && checkedHandoff.status === 'declared-handoff-reconciled' &&
    checkedHandoff.inputSha256 === handoffSha256 && checkedHandoff.protocolSha256 === handoff.protocolSha256,
    'Expected a reconciled checker receipt for these exact handoff bytes.');
  valid(crosswalk?.schemaVersion === 1 && crosswalk.handoffSha256 === handoffSha256, 'Crosswalk handoff binding mismatch.');
  const includedReports = handoff.reports.filter(row => row.fullText === 'include');
  const studyIds = new Set(includedReports.map(row => row.studyId));
  const streams = handoff.exports.map(row => ({ id: row.id, records: row.recordIds.length }));
  const flow = { records: streams.reduce((sum, row) => sum + row.records, 0), reports: handoff.reports.length,
    duplicateRecordLinks: handoff.links.length - handoff.reports.length, includedReports: includedReports.length,
    includedStudies: studyIds.size };
  valid(flow.records === checkedHandoff.counts?.sourceRecords && flow.reports === checkedHandoff.counts.distinctLinkedReports &&
    flow.duplicateRecordLinks === checkedHandoff.counts.duplicateRecordLinks &&
    flow.includedReports === checkedHandoff.counts.fullText?.include && flow.includedStudies === checkedHandoff.provisionalIncludedStudies,
    'Handoff checker counts disagree with the declared ledger.');

  const { flowStudyIds, synthesis, appraisals, sensitivities, registrationDisclosure } = crosswalk;
  valid(sameSet(flowStudyIds, studyIds), 'Flow must name each included study exactly once.');
  valid(list(synthesis) && sameSet(synthesis.map(row => row?.studyId), studyIds) &&
    synthesis.every(row => id(row.estimandId)), 'Synthesis must name each included study exactly once with its declared estimand.');
  valid(list(appraisals) && sameSet(appraisals.map(row => row?.studyId), studyIds) &&
    appraisals.every(row => text(row.locator)), 'Missing or invalid required study appraisal.');
  valid(list(sensitivities) && unique(sensitivities.map(row => row?.id)) && sensitivities.every(row => id(row?.id) &&
    list(row.retainedStudyIds) && list(row.omissions) && row.omissions.every(item => text(item?.reason)) &&
    sameSet([...row.retainedStudyIds, ...row.omissions.map(item => item.studyId)], studyIds)),
    'Sensitivity must account for every synthesis study once with reasons for omissions.');
  const declaredEstimands = new Set(synthesis.map(row => row.estimandId));
  const noPool = crosswalk.noPool ?? null;
  if (declaredEstimands.size > 1) {
    valid(text(noPool?.reason) && sensitivities.some(row => row.id === noPool.sensitivityId),
      'Mismatched declared estimands require a no-pool rationale and a valid sensitivity link.');
  } else if (noPool !== null) {
    valid(text(noPool.reason) && sensitivities.some(row => row.id === noPool.sensitivityId), 'Invalid no-pool declaration.');
  }
  valid(registrationDisclosure === null || text(registrationDisclosure), 'Expected a registration disclosure or null.');
  return { handoffSha256, crosswalkSha256: digest(crosswalk), streams, flow, synthesisStudyCount: synthesis.length,
    studyIds: [...studyIds], estimandCheck: declaredEstimands.size > 1 ? 'mismatched' : declaredEstimands.size ? 'common' : 'empty',
    noPool, sensitivities, openItems: registrationDisclosure === null ? ['registration-disclosure'] : [],
    status: registrationDisclosure === null ? 'open' : 'declared-crosswalk-reconciled' };
}
