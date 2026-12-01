// Pure projections of held fictional records. No collection or side effects.
function requireThat(ok, message) {
  if (!ok) throw new TypeError(message);
}
const tuple = (...parts) => JSON.stringify(parts);
const text = value => typeof value === 'string' && value.trim().length > 0;
const allText = (...values) => values.every(text);
function date(value) {
  requireThat(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Expected a date');
  const parsed = new Date(value);
  requireThat(Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value, 'Invalid date');
  return value;
}
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function remember(map, key, row) {
  requireThat(!map.has(key) || JSON.stringify(map.get(key)) === JSON.stringify(row), 'Conflicting repeat');
  map.set(key, row);
}

export function maintenanceQueue({ outputs, findings, asOf }) {
  date(asOf);
  const artifacts = new Map();
  for (const { artifact, revision, overlap = null } of outputs) {
    requireThat(allText(artifact, revision) && (overlap === null || text(overlap)), 'Invalid output');
    remember(artifacts, artifact, { artifact, revision, overlap });
  }
  const byFinding = new Map();
  const impactRank = ['downstream-breaking', 'material', 'cosmetic'];
  for (const { artifact, revision, defect, impact, ref, observedOn, owner, checkOn, closureTest, nextRevision } of findings) {
    const output = artifacts.get(artifact);
    requireThat(output?.revision === revision && allText(artifact, revision, defect, ref, owner, closureTest, nextRevision) &&
      nextRevision !== revision && impactRank.includes(impact) && date(observedOn) <= asOf && date(checkOn) >= asOf, 'Invalid maintenance finding');
    // A shared display copy is not another artifact, and a distinct defect is not a duplicate.
    const peers = output.overlap === null ? [] : [...artifacts.values()]
      .filter(other => other.artifact !== artifact && other.overlap === output.overlap)
      .map(other => other.artifact).sort(compare);
    remember(byFinding, tuple(artifact, revision, defect), {
      artifact, revision, defect, impact, ref, observedOn, owner, checkOn, closureTest, nextRevision,
      action: peers.length ? 'consolidate' : 'refresh', peers, status: 'pending-check',
    });
  }
  return [...byFinding.values()].sort((a, b) => impactRank.indexOf(a.impact) - impactRank.indexOf(b.impact) ||
    compare(a.observedOn, b.observedOn) || compare(a.artifact, b.artifact) || compare(a.defect, b.defect));
}

function snapshotRows({ tag, items }) {
  requireThat(text(tag), 'Missing snapshot tag');
  const rows = new Map();
  for (const { repository, kind, number, state, ref, comments = [] } of items) {
    requireThat(allText(repository, state, ref) && ['issue', 'pr', 'release'].includes(kind) &&
      Number.isSafeInteger(number) && number > 0, 'Invalid repository item');
    const key = tuple(repository, kind, number);
    const row = { repository, kind, number, state, ref };
    if (!rows.has(key)) rows.set(key, { row, comments: new Map() });
    const entry = rows.get(key);
    requireThat(JSON.stringify(entry.row) === JSON.stringify(row), 'Conflicting repository item');
    for (const { id, ref: commentRef, confirmed } of comments) {
      requireThat(allText(id, commentRef) && typeof confirmed === 'boolean', 'Invalid comment');
      remember(entry.comments, id, { id, ref: commentRef, confirmed });
    }
  }
  return rows;
}

export function repositoryLedger({ before, after, reports }) {
  requireThat(before.tag !== after.tag, 'Snapshot tags must differ');
  const prior = snapshotRows(before);
  const current = snapshotRows(after);
  const rows = [...current].map(([key, { row, comments }]) => {
    const previous = prior.get(key);
    const newConfirmed = [...comments.values()].filter(comment => comment.confirmed &&
      (!previous?.comments.get(comment.id)?.confirmed || previous.comments.get(comment.id).ref !== comment.ref));
    const change = !previous ? 'new-in-snapshot' : previous.row.state !== row.state || newConfirmed.length ? 'changed' : 'unchanged';
    return { ...row, change, priorState: previous?.row.state ?? null, priorRef: previous?.row.ref ?? null,
      comments: [...comments.values()], newConfirmed };
  });
  // Omission is not removal, even when a scope was expected to be covered.
  const notObserved = [...prior].filter(([key]) => !current.has(key)).map(([, { row }]) => row);
  const gaps = [before, after].flatMap(({ tag, coverage }) => coverage.filter(row => row.status === 'unavailable')
    .map(({ repository, scope, ref }) => ({ tag, repository, scope, ref })));
  const openReports = reports.map(({ id, ref, owner, nextCheck, scope, scopeGap }) => {
    requireThat(allText(id, ref, owner, scope) && (scopeGap === null || text(scopeGap)), 'Invalid report');
    date(nextCheck);
    return { id, ref, owner, nextCheck, scope, scopeGap, status: 'unverified' };
  });
  const plainText = [
    `Snapshots: ${before.tag} -> ${after.tag}`,
    ...rows.map(row => `${row.repository} ${row.kind} #${row.number}: ${row.change}; ${row.priorState ?? 'not observed'} -> ${row.state}; evidence ${row.priorRef ?? 'none'} -> ${row.ref}${row.newConfirmed.map(c => `; newly confirmed ${c.ref}`).join('')}`),
    ...notObserved.map(row => `${row.repository} ${row.kind} #${row.number}: not observed in current snapshot`),
    ...gaps.map(gap => `${gap.tag} ${gap.repository}: unavailable scope ${gap.scope} (${gap.ref})`),
    ...openReports.map(report => `Unverified report ${report.id} (${report.ref}); scope ${report.scope}; owner ${report.owner}; next check ${report.nextCheck}${report.scopeGap ? `; scope gap ${report.scopeGap}` : ''}`),
  ].join('\n');
  return { rows, notObserved, gaps, openReports, plainText };
}

export function requirementRecord({ rules, revisions, checks, asOf }) {
  date(asOf);
  return rules.map(rule => {
    const { id, kind, submission, announcedOn, effectiveOn, action, ref } = rule;
    requireThat(allText(id, kind, submission, action, ref) && date(announcedOn) <= date(effectiveOn) && announcedOn <= asOf, 'Invalid rule');
    const binding = asOf >= effectiveOn;
    const affected = [], excluded = [];
    for (const revision of revisions) {
      const { artifact, revision: rev, owner, plannedOn } = revision;
      requireThat(allText(artifact, rev, owner), 'Invalid revision');
      date(plannedOn);
      const reason = revision.kind !== kind || revision.submission !== submission ? 'scope-mismatch' :
        plannedOn < effectiveOn ? 'before-effective-date' : null;
      if (reason) { excluded.push({ artifact, revision: rev, reason }); continue; }
      const matching = checks.filter(check => check.rule === id && check.artifact === artifact && check.revision === rev);
      for (const check of matching) date(check.on);
      const eligible = matching.filter(check => check.on >= effectiveOn && check.on <= asOf)
        .sort((a, b) => compare(b.on, a.on));
      const latest = eligible.filter(check => check.on === eligible[0]?.on);
      const verified = binding && latest.length > 0 && latest.every(check => check.pass === true && text(check.ref));
      const priorClosure = matching.some(check => check.claimedClosed === true && check.on <= asOf);
      affected.push({ artifact, revision: rev, owner, plannedOn, action, notBefore: effectiveOn,
        status: verified ? 'verified-in-fixture' : priorClosure ? 'reopened' : 'pending-verification',
        verificationRefs: verified ? [...new Set(latest.map(check => check.ref))] : [] });
    }
    return { id, ref, announcedOn, effectiveOn, binding, affected, excluded };
  });
}

export function availabilityRecord({ owner, slotMinutes, outageSlots, startMinute, slotCount, probes, alerts }) {
  requireThat(text(owner) && [slotMinutes, outageSlots, slotCount].every(n => Number.isSafeInteger(n) && n > 0) &&
    Number.isSafeInteger(startMinute) && startMinute >= 0 && Number.isSafeInteger(startMinute + slotMinutes * slotCount), 'Invalid schedule');
  const scheduled = new Map();
  for (const { minute, status, ref, revision = null } of probes) {
    const offset = (minute - startMinute) / slotMinutes;
    requireThat(Number.isSafeInteger(minute) && Number.isInteger(offset) && offset >= 0 && offset < slotCount &&
      text(ref) && ['partial', 'failed', 'healthy'].includes(status) && (revision === null || text(revision)), 'Invalid probe');
    remember(scheduled, minute, { minute, status, ref, revision });
  }
  const slots = Array.from({ length: slotCount }, (_, i) => {
    const minute = startMinute + i * slotMinutes;
    const probe = scheduled.get(minute);
    return { minute, state: !probe ? 'missing-coverage' : probe.status === 'healthy' ? 'healthy' : 'degradation', ref: probe?.ref ?? null };
  });
  const outages = [];
  for (let i = 0; i < slots.length;) {
    const first = i;
    while (i < slots.length && scheduled.get(slots[i].minute)?.status === 'failed') i++;
    if (i === first) { i++; continue; }
    if (i - first < outageSlots) continue;
    for (let j = first; j < i; j++) slots[j].state = 'outage';
    const began = slots[first].minute;
    const thresholdMinute = slots[first + outageSlots - 1].minute;
    const alertRefs = alerts.filter(alert => alert.outageStart === began && Number.isSafeInteger(alert.minute) &&
      alert.minute >= thresholdMinute && alert.minute < began + (i - first) * slotMinutes && text(alert.ref)).map(alert => alert.ref);
    outages.push({ owner, began, thresholdMinute, observedOutageMinutes: (i - first) * slotMinutes,
      alertRefs: [...new Set(alertRefs)], alertDrill: alertRefs.length ? 'evidenced-in-fixture' : 'failed-missing-evidence' });
  }
  // A partial or unpinned healthy observation cannot establish restoration. Do not
  // bridge a coverage gap or a separate failed run to establish a duration.
  const recovery = outages.map(outage => {
    const after = outage.began + outage.observedOutageMinutes;
    const partialMinutes = [];
    for (let minute = after; minute < startMinute + slotCount * slotMinutes; minute += slotMinutes) {
      const probe = scheduled.get(minute);
      if (!probe || probe.status === 'failed') break;
      if (probe.status === 'partial') { partialMinutes.push(minute); continue; }
      if (probe.revision) return { owner, outageStart: outage.began, partialMinutes,
        restored: { minute, revision: probe.revision, ref: probe.ref }, onsetToRestoredMinutes: minute - outage.began };
    }
    return { owner, outageStart: outage.began, partialMinutes, restored: null, onsetToRestoredMinutes: null };
  });
  return { slots, outages, recovery };
}

export function literatureDigest({ topic, prior, current, cutoff, channels }) {
  date(cutoff);
  requireThat(text(topic), 'Missing saved topic');
  const seen = new Set(prior.map(({ work, version }) => {
    requireThat(allText(work, version), 'Invalid prior work-version');
    return tuple(work, version);
  }));
  const updates = new Map();
  const suppressed = new Set();
  const channelIds = new Set(channels.map(channel => channel.id));
  for (const { work, version, observedOn, channel, ref } of current) {
    requireThat(allText(work, version, ref) && channelIds.has(channel), 'Invalid work-version capture');
    if (date(observedOn) > cutoff) continue;
    const key = tuple(work, version);
    if (seen.has(key)) { suppressed.add(key); continue; }
    if (!updates.has(key)) updates.set(key, { work, version, receipts: new Map() });
    remember(updates.get(key).receipts, tuple(channel, ref, observedOn), { channel, ref, observedOn });
  }
  const gaps = channels.filter(channel => channel.status === 'unavailable').map(({ id, ref }) => ({ channel: id, ref, cutoff }));
  const proposedFallbacks = channels.filter(channel => channel.status === 'unavailable' && text(channel.fallback))
    .map(({ id, fallback }) => ({ channel: id, action: fallback, status: 'proposed-only' }));
  return { topic, cutoff, updates: [...updates.values()].map(({ work, version, receipts }) => ({ work, version, receipts: [...receipts.values()] })),
    suppressed: [...suppressed].map(key => { const [work, version] = JSON.parse(key); return { work, version }; }), gaps, proposedFallbacks };
}
