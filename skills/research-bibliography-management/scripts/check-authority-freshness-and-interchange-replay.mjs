import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const requireValid = (condition, message) => { if (!condition) throw new Error(message); };
const exact = (row, keys) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const match = (value, pattern) => typeof value === 'string' && pattern.test(value);
const localId = value => match(value, /^fixture:[a-z0-9-]{1,64}(?![\s\S])/u);
const locator = value => match(value, /^fixture:[a-z0-9-]{1,64}#[a-z0-9-]{1,64}(?![\s\S])/u);
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 200 &&
  value === value.trim() && !/[\p{Cc}\p{Cs}]/u.test(value);
const orgId = value => match(value, /^fixture-ror:[a-z0-9-]{1,64}(?![\s\S])/u);
const personId = value => match(value, /^fixture-orcid:[0-9]{4}(?:-[0-9]{4}){2}-[0-9]{3}[0-9X](?![\s\S])/u);

function readPinnedText(bytes, pin) {
  requireValid(bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= 65_536, 'Expected 1–65536 snapshot bytes.');
  const held = Buffer.from(bytes);
  requireValid(sha256(held) === pin, 'Snapshot SHA-256 mismatch.');
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(held);
}

function readSnapshot(bytes, pin) {
  const source = readPinnedText(bytes, pin);
  const value = JSON.parse(source);
  requireValid(`${JSON.stringify(value)}\n` === source, 'Expected compact UTF-8 JSON plus one LF.');
  return value;
}

// Replay only supplied synthetic evidence and decisions; do not make or authenticate them.
export function replayAuthority(bytes, pin) {
  const snapshot = readSnapshot(bytes, pin);
  requireValid(exact(snapshot, ['schemaVersion', 'persons', 'claims']) && snapshot.schemaVersion === 1 &&
    Array.isArray(snapshot.persons) && snapshot.persons.length <= 64 &&
    Array.isArray(snapshot.claims) && snapshot.claims.length <= 128, 'Invalid authority snapshot.');
  const persons = new Map();
  for (const row of snapshot.persons) {
    requireValid(exact(row, ['id', 'name']) && localId(row.id) && label(row.name) && !persons.has(row.id), 'Invalid or duplicate person.');
    persons.set(row.id, row);
  }
  const seen = new Set();
  const boundOrcids = new Set();
  const links = [];
  const observations = snapshot.claims.map(row => {
    requireValid(exact(row, ['kind', 'subject', 'raw', 'month', 'candidates', 'decision']) &&
      ['organization', 'orcid', 'affiliation', 'work'].includes(row.kind) && localId(row.subject) && label(row.raw) &&
      (row.kind === 'affiliation' ? match(row.month, /^[0-9]{4}-(?:0[1-9]|1[0-2])(?![\s\S])/u) : row.month === null) &&
      (!['orcid', 'affiliation'].includes(row.kind) || persons.has(row.subject)) &&
      Array.isArray(row.candidates) && row.candidates.length <= 16, 'Invalid authority claim.');
    const key = JSON.stringify([row.kind, row.subject, row.month]);
    requireValid(!seen.has(key), 'Duplicate authority claim scope.');
    seen.add(key);
    const candidates = new Map();
    const usedEvidence = new Set();
    for (const candidate of row.candidates) {
      requireValid(exact(candidate, ['id', 'evidence']) && !candidates.has(candidate.id) &&
        (row.kind === 'work' ? persons.has(candidate.id) : row.kind === 'orcid' ? personId(candidate.id) : orgId(candidate.id)) &&
        Array.isArray(candidate.evidence) && candidate.evidence.length <= 8 && candidate.evidence.every(locator), 'Invalid or duplicate candidate.');
      for (const ref of candidate.evidence) {
        requireValid(!usedEvidence.has(ref), 'Evidence locator must identify one candidate per claim.');
        usedEvidence.add(ref);
      }
      candidates.set(candidate.id, candidate.evidence);
    }
    const supported = row.candidates.filter(candidate => candidate.evidence.length > 0);
    const conflict = supported.length > 1;
    const decision = row.decision;
    if (decision !== null) {
      requireValid(exact(decision, ['id', 'evidence', 'record']) && locator(decision.record) &&
        !usedEvidence.has(decision.record) && !conflict && candidates.get(decision.id)?.includes(decision.evidence),
      'Recorded decision must bind one exact, evidenced candidate without conflict.');
      if (row.kind === 'orcid') {
        requireValid(!boundOrcids.has(decision.id), 'One ORCID cannot bind multiple local people.');
        boundOrcids.add(decision.id);
      }
      if (row.kind === 'work') links.push({ work: row.subject, person: decision.id, evidence: decision.evidence, record: decision.record });
    }
    return { ...row, status: decision !== null ? 'recorded-match' : conflict ? 'conflict' : supported.length ? 'source-supported' :
      row.candidates.length ? 'unresolved' : 'absent' };
  });
  return { snapshotSha256: pin, persons: snapshot.persons, observations, exportLinks: links };
}

const citationKey = value => match(value, /^[A-Za-z][A-Za-z0-9:_-]{0,95}(?![\s\S])/u);
const formats = ['bibtex', 'ris'];
const settingFields = ['format', 'includeNotes', 'useJournalAbbreviations'];

function collection(bytes, pin) {
  const value = readSnapshot(bytes, pin);
  requireValid(exact(value, ['schemaVersion', 'collectionId', 'revision', 'settings', 'items']) && value.schemaVersion === 1 &&
    localId(value.collectionId) && Number.isSafeInteger(value.revision) && value.revision >= 1 &&
    exact(value.settings, settingFields) && formats.includes(value.settings.format) &&
    settingFields.slice(1).every(key => typeof value.settings[key] === 'boolean') &&
    Array.isArray(value.items) && value.items.length <= 512, 'Invalid collection snapshot.');
  const items = new Map();
  for (const row of value.items) {
    requireValid(exact(row, ['itemId', 'citationKey']) && localId(row.itemId) && citationKey(row.citationKey) && !items.has(row.itemId),
      'Invalid or duplicate collection item ID.');
    items.set(row.itemId, row.citationKey);
  }
  return { ...value, items };
}

function collisions(items, snapshot) {
  const byKey = new Map();
  for (const [itemId, key] of items) {
    const folded = key.toLowerCase();
    if (!byKey.has(folded)) byKey.set(folded, []);
    byKey.get(folded).push({ itemId, citationKey: key });
  }
  return [...byKey.values()].filter(rows => rows.length > 1).map(rows => ({ snapshot, rows }));
}

// Compare held snapshots, not live settings or a native collection exporter.
export function reviewExportFreshness(exportBytes, exportPin, currentBytes, currentPin) {
  const exported = collection(exportBytes, exportPin);
  const current = collection(currentBytes, currentPin);
  requireValid(current.collectionId === exported.collectionId && current.revision > exported.revision,
    'Expected a newer held snapshot of the same collection.');
  const added = [...current.items.keys()].filter(id => !exported.items.has(id));
  const removed = [...exported.items.keys()].filter(id => !current.items.has(id));
  const keys = [...exported.items].flatMap(([itemId, before]) => {
    const after = current.items.get(itemId);
    return after !== undefined && after !== before ? [{ itemId, before, after }] : [];
  });
  const settings = settingFields.flatMap(field => {
    const before = exported.settings[field], after = current.settings[field];
    return before !== after ? [{ field, before, after }] : [];
  });
  return {
    collectionId: current.collectionId, exportRevision: exported.revision, currentRevision: current.revision,
    exportSha256: exportPin, currentSha256: currentPin,
    membershipDrift: Boolean(added.length || removed.length), added, removed, keyChanges: keys, settingsDrift: settings,
    keyCollisions: [...collisions(exported.items, 'export'), ...collisions(current.items, 'current')],
    reExportPerformed: false,
  };
}

// Pair-specific preflight: the existing draft helpers only serialize family/given.
// Report potential loss and withhold handoff; never flatten or strip the input.
export function reviewInterchangeParticles(bytes, pin) {
  const worklist = readSnapshot(bytes, pin);
  requireValid(exact(worklist, ['schemaVersion', 'records']) && worklist.schemaVersion === 1 &&
    Array.isArray(worklist.records) && worklist.records.length > 0 && worklist.records.length <= 64, 'Invalid fixture worklist.');
  const ids = new Set();
  const keys = new Set();
  const findings = [];
  for (const record of worklist.records) {
    const { id, bibtex } = record ?? {};
    requireValid(label(id) && !ids.has(id) && citationKey(bibtex?.key) && !keys.has(bibtex.key.toLowerCase()) &&
      Array.isArray(bibtex.authors) && bibtex.authors.length > 0 && bibtex.authors.length <= 64, 'Invalid or colliding fixture record.');
    ids.add(id);
    keys.add(bibtex.key.toLowerCase());
    for (const [index, author] of bibtex.authors.entries()) {
      const particle = !!author && Object.hasOwn(author, 'non-dropping-particle');
      requireValid(exact(author, particle ? ['family', 'given', 'non-dropping-particle'] : ['family', 'given']) &&
        label(author.family) && label(author.given) && (!particle || label(author['non-dropping-particle'])), 'Invalid fixture author.');
      if (particle) findings.push({ code: 'unrepresentable-author-particle', recordId: id, citationKey: bibtex.key,
        authorPosition: index + 1, field: 'non-dropping-particle', value: author['non-dropping-particle'], formats: [...formats] });
    }
  }
  return { inputSha256: pin, status: findings.length ? 'withhold-pair' : 'no-particle-findings', findings };
}

// A plain-text fixture with inline literal \cite{Key, Other}; not a TeX parser.
export function recordStaticDraftCitations(bytes, pin) {
  const source = readPinnedText(bytes, pin);
  const citationKeys = [];
  const prose = source.replace(/\\cite\{([^{}\\%\r\n]*)\}/gu, (_, list) => {
    const keys = list.split(',').map(key => key.replace(/^[ \t]+|[ \t]+$/gu, ''));
    requireValid(citationKeys.length + keys.length <= 4096 && keys.every(citationKey), 'Invalid or excessive literal citation keys.');
    for (const key of keys) citationKeys.push(key);
    return '';
  });
  requireValid(!/[\\{}%$&#_^~\p{Cf}\p{Zl}\p{Zp}]/u.test(prose) && !/\p{Cc}/u.test(prose.replace(/\r?\n|\t/gu, '')),
    'Unsupported draft syntax; use a reviewed usage manifest for a general manuscript.');
  return { draftSha256: pin, manifest: { schemaVersion: 1, citationKeys } };
}
