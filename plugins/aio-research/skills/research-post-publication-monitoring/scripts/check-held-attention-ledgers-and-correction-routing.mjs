// Deterministic projections of held, fictional records. No I/O or external review.
const need = (ok, message) => { if (!ok) throw new TypeError(message); };
const token = v => typeof v === 'string' && v.length > 0 && v.length <= 160 && v === v.trim();
const list = v => Array.isArray(v) && v.length <= 256;
const count = v => Number.isSafeInteger(v) && v >= 0;
const key = (...parts) => JSON.stringify(parts);
function date(v) {
  need(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v, 'Expected a UTC calendar date');
  return v;
}
function window(v) {
  if (v === null) return null;
  need(v && date(v.start) <= date(v.end), 'Invalid coverage window');
  return { start: v.start, end: v.end };
}
function doi(v) {
  need(token(v), 'Expected DOI');
  const id = v.toLowerCase().replace(/^https:\/\/doi\.org\//, '');
  need(/^10\.\d{4,9}\/[-a-z0-9._;()/:]+$/.test(id), 'Invalid DOI');
  return id;
}

export function reviewQueueCapacity(rows, reviewer) {
  need(list(rows) && token(reviewer), 'Invalid queue review');
  const seen = new Set();
  const ranked = [], withheld = [], proposedReviews = [];
  for (const { queue, ref, load, capacity, thresholdBps } of rows) {
    need(token(queue) && !seen.has(queue) && token(ref) && count(load) &&
      (capacity === null || (count(capacity) && capacity > 0)) && count(thresholdBps) && thresholdBps <= 10_000,
    'Invalid queue observation');
    seen.add(queue);
    const observation = { queue, ref, load, capacity, thresholdBps };
    if (capacity === null) withheld.push({ ...observation, reason: 'missing-exposure' });
    else ranked.push(observation);
  }
  ranked.sort((a, b) => {
    const diff = BigInt(b.load) * BigInt(a.capacity) - BigInt(a.load) * BigInt(b.capacity);
    return diff < 0n ? -1 : diff > 0n ? 1 : 0;
  });
  const ranks = ranked.map((row, i) => {
    const breach = BigInt(row.load) * 10_000n > BigInt(row.capacity) * BigInt(row.thresholdBps);
    if (breach) proposedReviews.push({ queue: row.queue, ref: row.ref, reviewer, status: 'proposed-only' });
    return { ...row, rank: i + 1, breach };
  });
  return { ranks, withheld, proposedReviews };
}

export function annualImpact(rows) {
  need(list(rows), 'Invalid annual snapshots');
  const seen = new Set();
  return rows.map(({ year, source, capturedOn, category, value, quartile }) => {
    need(Number.isInteger(year) && year >= 1 && year <= 9999 && !seen.has(year) && token(source), 'Invalid annual record');
    seen.add(year);
    if (value === null) need(quartile === null && category === null && capturedOn === null, 'Missing year cannot carry a measurement');
    else need(date(capturedOn) && token(category) && Number.isFinite(value) && value >= 0 && /^Q[1-4]$/.test(quartile), 'Invalid measurement');
    return { year, source, capturedOn, category, value, quartile };
  }).sort((a, b) => a.year - b.year);
}

export function attentionLedger(rows) {
  need(list(rows), 'Invalid attention rows');
  const entries = new Map();
  for (const { work, kind, source, ref, eventId = null, eventOn = null, capturedOn, coverage, value = null, availability } of rows) {
    const id = doi(work);
    const isEvent = eventId !== null;
    need(['mention', 'citation', 'correction', 'usage'].includes(kind) && token(source) && token(ref) &&
      date(capturedOn), 'Invalid attention metadata');
    const span = window(coverage);
    need(span === null || span.end <= capturedOn, 'Coverage extends past capture');
    if (isEvent) {
      need(kind !== 'usage' && token(eventId) && date(eventOn) <= capturedOn && value === null && availability === undefined,
        'Invalid event');
    } else {
      need(kind !== 'correction' && eventOn === null && (availability === 'measured' ? count(value) :
        ['unavailable', 'suppressed'].includes(availability) && value === null), 'Invalid snapshot value');
    }
    const identity = isEvent ? key('event', source, eventId) : key('snapshot', source, id, kind, capturedOn, span);
    const fixed = { work: id, kind, source, eventId, eventOn, value,
      availability: isEvent ? 'event' : availability, route: kind === 'correction' ? 'notice-review' : 'observation' };
    const entry = entries.get(identity) ?? { ...fixed, captures: [] };
    need(Object.entries(fixed).every(([k, v]) => entry[k] === v), 'Conflicting repeat observation');
    const capture = { ref, capturedOn, coverage: span, coverageIssue: span === null ? 'unknown-scope' : null };
    if (!entry.captures.some(c => key(c) === key(capture))) entry.captures.push(capture);
    entries.set(identity, entry);
  }
  return [...entries.values()];
}

export function discoveryLedger({ work, questions, surfaces, dates, captures }) {
  const target = doi(work);
  const axis = a => Array.isArray(a) && a.length === 2 && a.every(token) && a[0] !== a[1];
  need(axis(questions) && axis(surfaces) && axis(dates) && date(dates[0]) < date(dates[1]) && list(captures), 'Invalid discovery grid');
  const byCell = new Map();
  for (const { question, surface, capturedOn, ref, mentioned, citations, proxies } of captures) {
    const id = key(question, surface, capturedOn);
    need(questions.includes(question) && surfaces.includes(surface) && dates.includes(capturedOn) && !byCell.has(id) &&
      token(ref) && typeof mentioned === 'boolean' && list(citations) && list(proxies) && proxies.every(token), 'Invalid capture');
    byCell.set(id, { status: 'captured', ref, mentioned, exactCitation: citations.map(doi).includes(target), proxies: [...proxies] });
  }
  return dates.flatMap(capturedOn => surfaces.flatMap(surface => questions.map(question => ({
    question, surface, capturedOn, ...(byCell.get(key(question, surface, capturedOn)) ??
      { status: 'unknown', ref: null, mentioned: null, exactCitation: null, proxies: null }),
  }))));
}

export function draftPrivateDigest({ start, end, audience, records }) {
  need(window({ start, end }) && token(audience) && list(records), 'Invalid digest');
  const updates = new Map();
  for (const { work, eventOn, capturedOn, status, sourceRef, note } of records) {
    const id = doi(work);
    need(date(eventOn) <= date(capturedOn) && ['lead', 'source-confirmed'].includes(status) && token(sourceRef) && token(note),
      'Invalid digest record');
    if (status === 'lead' || eventOn < start || capturedOn > end) continue;
    const update = { work: id, eventOn, capturedOn, sourceRef, note };
    need(!updates.has(sourceRef) || key(updates.get(sourceRef)) === key(update), 'Conflicting confirmed update');
    updates.set(sourceRef, update);
  }
  return { start, end, audience, status: 'private-draft', delivery: 'not-sent', updates: [...updates.values()] };
}

export function classificationReceipt({ record, release, assertions }) {
  need(token(record) && token(release) && list(assertions) && assertions.length > 1, 'Invalid classification receipt');
  const seen = new Set();
  const retained = assertions.map(({ source, ref, reviewLevel, classification }) => {
    need([source, ref, reviewLevel, classification].every(token) && !seen.has(key(source, ref)), 'Invalid assertion');
    seen.add(key(source, ref));
    return { source, ref, reviewLevel, classification };
  });
  return { record, release, assertions: retained,
    conflict: new Set(retained.map(row => row.classification)).size > 1, selectedClassification: null, recommendation: null };
}

export function reviewWatchlistDelta({ studies, claims, correction }) {
  need(list(studies) && list(claims) && correction && token(correction.ref) && date(correction.observedOn), 'Invalid delta');
  const byAlias = new Map();
  const studyIds = new Set();
  for (const { study, aliases } of studies) {
    need(token(study) && !studyIds.has(study) && list(aliases) && aliases.length > 0, 'Invalid study');
    studyIds.add(study);
    for (const alias of aliases.map(doi)) {
      need(!byAlias.has(alias) || byAlias.get(alias) === study, 'Ambiguous alias');
      byAlias.set(alias, study);
    }
  }
  const affected = byAlias.get(doi(correction.work));
  need(affected !== undefined, 'Correction work is not resolved');
  const seen = new Set();
  return { correction: { study: affected, ref: correction.ref, observedOn: correction.observedOn },
    claims: claims.map(({ claim, paths }) => {
      need(token(claim) && !seen.has(claim) && list(paths) && paths.length > 0, 'Invalid claim paths');
      seen.add(claim);
      const evidence = paths.map(({ work, ref }) => {
        const study = byAlias.get(doi(work));
        need(study !== undefined && token(ref), 'Unresolved evidence path');
        return { work, ref, study, status: study === affected ? 'recheck' : 'retained' };
      });
      const studyIds = rows => [...new Set(rows.map(row => row.study))];
      return { claim, status: evidence.some(row => row.status === 'recheck') ? 'reopened' : 'unchanged', evidence,
        trackedStudies: studyIds(evidence), unaffectedStudies: studyIds(evidence.filter(row => row.status === 'retained')) };
    }) };
}
