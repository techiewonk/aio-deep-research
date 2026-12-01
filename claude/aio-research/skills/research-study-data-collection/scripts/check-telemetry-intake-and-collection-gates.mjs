import { createHash } from 'node:crypto';

// Local fictional records only. No transport, persistence, or authority lookup.
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const token = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const tick = value => Number.isSafeInteger(value) && value >= 0;
const pair = (a, b) => JSON.stringify([a, b]);

export function reconcileTelemetry({ pinned, candidate, sessions, expected, events }) {
  const keys = ['start', 'complete'];
  const grants = new Map(sessions.map(({ id, consentAt }) => [id, consentAt]));
  const drift = keys.filter(key => candidate.revision !== pinned.revision ||
    candidate.triggers[key] !== pinned.triggers[key]);
  const exclusions = {};
  const exclude = reason => { exclusions[reason] = (exclusions[reason] ?? 0) + 1; };
  const byId = new Map();
  const obsolete = new Set();
  for (const event of events) {
    const consent = grants.get(event.session);
    if (!tick(consent) || !tick(event.at) || event.at < consent) {
      exclude('authorization');
      continue;
    }
    if (event.revision !== pinned.revision) { exclude('event-revision'); continue; }
    if (!keys.includes(event.key)) {
      if (Object.hasOwn(pinned.obsolete, event.key)) {
        obsolete.add(pair(event.session, pinned.obsolete[event.key]));
        exclude('obsolete-key');
      } else exclude('unknown-key');
      continue;
    }
    if (drift.includes(event.key)) { exclude('trigger-drift'); continue; }
    if (!token(event.id)) { exclude('invalid-id'); continue; }
    const { id, session, key, at } = event;
    const prior = byId.get(id);
    if (prior) {
      exclude('duplicate-id');
      if (prior.session !== session || prior.key !== key || prior.at !== at) prior.conflict = true;
    } else byId.set(id, { session, key, at });
  }

  const started = new Map();
  const completed = new Set();
  const emitted = new Set();
  for (const { session, key, at, conflict } of [...byId.values()].sort((a, b) => a.at - b.at)) {
    if (conflict) { exclude('conflicting-id'); continue; }
    emitted.add(pair(session, key));
    if (key === 'start') {
      if (started.has(session)) exclude('repeated-start');
      else started.set(session, at);
    } else if (!started.has(session) || started.get(session) >= at) exclude('completion-without-prior-start');
    else if (completed.has(session)) exclude('repeated-completion');
    else completed.add(session);
  }
  return {
    schemaRevision: pinned.revision, schemaOwner: pinned.owner, triggerDrift: drift,
    cohort: [...grants.values()].filter(tick).length,
    started: started.size, completed: completed.size,
    completionRate: started.size ? completed.size / started.size : null,
    eligibleCount: started.size + completed.size,
    exclusions,
    emissionGaps: expected.flatMap(({ session, key }) => {
      const label = pair(session, key);
      if (!tick(grants.get(session)) || emitted.has(label)) return [];
      const reason = drift.includes(key) ? 'trigger-drift' : obsolete.has(label) ? 'obsolete-key' : 'missing-emission';
      return [{ session, key, reason }];
    }),
  };
}

export function mappingReceipt(ledger, visits) {
  return {
    revision: ledger.revision,
    mappings: ledger.entries.map(entry => {
      const reasons = [];
      if (entry.sourceTerms.some(term => !Object.hasOwn(entry.crosswalk, term) ||
        !entry.targetTerms.includes(entry.crosswalk[term]))) reasons.push('missing-controlled-term-crosswalk');
      const hasRepeat = visits.some(visit => visit.form === entry.form && Number.isSafeInteger(visit.repeat) && visit.repeat > 0);
      if ((hasRepeat || entry.sourceGrain === 'visit-repeat') && entry.targetGrain !== 'visit-repeat') {
        reasons.push('repeat-event-grain-mismatch');
      }
      return { mappingId: entry.id, status: reasons.length ? 'blocked' : 'ready-for-local-review', reasons };
    }),
  };
}

// Rectangles in integer pixel coordinates; calibration applies to pixel area, not intensity.
export function regionReceipts(image, regions) {
  return regions.map(region => {
    const reasons = [];
    const { plane } = region;
    const source = token(plane) && Object.hasOwn(image.planes, plane) ? image.planes[plane] : null;
    if (!source || !tick(source.width) || !tick(source.height) || !source.width || !source.height) {
      reasons.push('missing-source-plane');
    }
    if (region.imageRevision !== image.revision) reasons.push('image-revision-mismatch');
    if (!Number.isFinite(image.scale) || image.scale <= 0 || region.scale !== image.scale ||
      !token(image.unit) || region.unit !== image.unit) reasons.push('pixel-scale-mismatch');
    const { x, y, width, height } = region;
    if (!tick(x) || !tick(y) || !tick(width) || !tick(height) || !width || !height ||
      (source && (x + width > source.width || y + height > source.height))) reasons.push('invalid-bounds');
    const base = { regionId: region.id, reasons };
    if (reasons.length) return { ...base, status: 'blocked' };
    return { ...base, status: 'measured', imageRevision: image.revision, plane,
      area: width * height * image.scale ** 2, unit: `${image.unit}^2` };
  });
}

export function stageBatches(contract, batches, checkpoint) {
  const { revision, scope, consentField } = contract;
  const genesis = digest([revision, scope, consentField]);
  const rowIds = new Set(), batchIds = new Set();
  let acceptedDigest = genesis, acceptedBatches = 0;
  const quarantined = [];
  const receipt = () => ({ acceptedDigest, acceptedBatches, acceptedRows: rowIds.size });
  const blocked = () => ({ status: 'checkpoint-mismatch' });
  const prefix = checkpoint === undefined ? 0 : checkpoint?.acceptedBatches;
  if (!tick(prefix) || prefix > batches.length ||
    (prefix === 0 && checkpoint !== undefined && checkpoint.acceptedDigest !== genesis)) return blocked();

  for (const [index, batch] of batches.entries()) {
    const reason = batch.scope !== scope ? 'scope-changed'
      : batch.consentField !== consentField ? 'consent-field-changed'
      : batch.revision !== revision ? 'schema-revision-changed'
      : !token(batch.id) || batchIds.has(batch.id) ? 'invalid-or-duplicate-batch-id'
      : !Array.isArray(batch.rows) || !batch.rows.length || batch.rows.some(row => !token(row.id) ||
        row[consentField] !== true || !Number.isSafeInteger(row.score)) ? 'invalid-or-unconsented-row'
      : new Set(batch.rows.map(row => row.id)).size !== batch.rows.length ||
        batch.rows.some(row => rowIds.has(row.id)) ? 'duplicate-row-id' : null;
    if (index < prefix && reason) return blocked();
    if (reason) {
      quarantined.push({ position: index + 1, reason });
      break; // Stop at the first failed batch so checkpoints always identify a contiguous prefix.
    }
    acceptedDigest = digest([acceptedDigest, batch.id, batch.rows.map(row => [row.id, row.score, row[consentField]])]);
    batch.rows.forEach(row => rowIds.add(row.id));
    batchIds.add(batch.id);
    acceptedBatches++;
    if (index + 1 === prefix && acceptedDigest !== checkpoint.acceptedDigest) return blocked();
  }
  return { status: quarantined.length ? 'quarantined' : 'staged', ...receipt(),
    newlyAcceptedBatches: acceptedBatches - prefix, quarantined };
}

export function collectionGate(plan, records) {
  const review = wave => {
    const grant = token(wave.approvalRef) && records.find(record => record.id === wave.approvalRef &&
      record.protocolRevision === plan.protocolRevision && record.instrumentRevision === plan.instrumentRevision &&
      record.operation === wave.operation && record.scope === wave.scope && record.decision === 'approved');
    return grant ? { status: 'fixture-traceable', approvalRef: grant.id, scope: grant.scope }
      : { status: 'blocked', reason: 'no-matching-scope-record' };
  };
  return { planRevision: plan.revision, protocolRevision: plan.protocolRevision,
    instrumentRevision: plan.instrumentRevision, firstWave: review(plan.firstWave), refresh: review(plan.refresh) };
}
