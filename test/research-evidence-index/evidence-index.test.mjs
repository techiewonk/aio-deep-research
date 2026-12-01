import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { queryIndex, previewAdd } from '../../skills/research-evidence-index/scripts/query-evidence-index.mjs';

const primary = 'paper-kites';
const other = 'tin-kites';
const start = '2025-01-01';
const cutoff = '2025-06-01';
const late = '2025-10-01';
const through = '2025-12-31';
const bytes = (value) => Buffer.from(JSON.stringify(value));
const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
const canonicalBytes = (value) => Buffer.from(JSON.stringify(value, (_key, item) => (
  item !== null && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]))
    : item
)));

const ref = ({ id, revision }) => ({ id, revision });
const record = (id, kind, fields = {}) => {
  const row = { project: primary, id, revision: 'r1', kind, effectiveOn: start, assertedOn: start, ...fields };
  return { ...row, sha256: sha(bytes(['fictional kite fixture', row.project, id, row.revision])) };
};
const provenance = (source, locator) => ({ ...ref(source), locator });
const edge = (id, from, to, relation, source, fields = {}) => ({
  project: primary, id, from: ref(from), to: ref(to), relation, effectiveOn: start, assertedOn: start,
  ...(source === undefined ? {} : { source }), ...fields,
});
const aliasRow = (alias, target, fields = {}) => ({
  project: primary, alias, target: ref(target), reviewed: true, effectiveOn: start,
  reviewSha256: sha(bytes(['fictional alias review', alias, ref(target)])), ...fields,
});
const aliasResult = ({ alias, target, reviewSha256 }) => ({ alias, target, reviewSha256 });

// One fictional index; every case uses its own small neighborhood of the same graph.
const ledger = record('kite-ledger', 'source');
const notes = record('trial-notes', 'source');
const previewClaim = record('tail-balance', 'claim');
const baseline = record('baseline-table', 'table');
const oldSupport = edge('baseline-support', baseline, previewClaim, 'empirical-support', provenance(ledger, 'row 1'));
const invalidBacklink = edge('baseline-unlocated', baseline, previewClaim, 'association');
const newTable = record('repeat-table', 'table', { effectiveOn: cutoff, assertedOn: cutoff });
const newConflict = edge('repeat-conflict', newTable, previewClaim, 'contradiction', provenance(ledger, 'row 2'), {
  effectiveOn: cutoff, assertedOn: cutoff,
});
const addedAlias = aliasRow('tail-balance-short-name', previewClaim, { effectiveOn: cutoff });
const foreignPreviewClaim = record(previewClaim.id, 'claim', { project: other });
const foreignBaseline = record(baseline.id, 'table', { project: other });
const foreignLedger = record(ledger.id, 'source', { project: other });
const foreignSupport = edge('foreign-baseline', foreignBaseline, foreignPreviewClaim, 'empirical-support',
  provenance(foreignLedger, 'row 1'), { project: other });

const renamed = record('crossbar-balance', 'claim', { revision: 'r2' });
const renamedAlias = aliasRow('spreader-balance', renamed);
const conflictingTable = record('crossbar-table', 'table');
const locatedSupport = edge('crossbar-support', baseline, renamed, 'empirical-support', provenance(ledger, 'row 3'));
const locatedConflict = edge('crossbar-conflict', conflictingTable, renamed, 'contradiction', provenance(notes, 'row 4'));
const unlocatedTable = record('unlocated-crossbar-table', 'table');
const noProvenance = edge('crossbar-no-locator', unlocatedTable, renamed, 'association');

const dated = record('tether-length', 'claim');
const lateRecord = record('late-claim', 'claim', { assertedOn: late });
const datedNow = edge('tether-visible', baseline, dated, 'empirical-support', provenance(ledger, 'row 5'));
const assertedLater = edge('tether-asserted-later', baseline, dated, 'contradiction', provenance(ledger, 'row 6'), {
  assertedOn: late,
});
const effectiveLater = edge('tether-effective-later', baseline, dated, 'association', provenance(ledger, 'row 7'), {
  effectiveOn: late,
});

const scoped = record('frame-shape', 'claim');
const foreignScoped = record(scoped.id, 'claim', { project: other });
const approved = aliasRow('frame-outline', scoped);
const pending = { project: primary, alias: 'frame-draft', target: ref(scoped), reviewed: false, effectiveOn: start };
const foreignOnlyTable = record('foreign-only-table', 'table', { project: other });
const scopedSupport = edge('frame-support', baseline, scoped, 'empirical-support', provenance(ledger, 'row 8'));
const orphan = edge('frame-orphan', foreignOnlyTable, scoped, 'association', provenance(ledger, 'row 9'));

const conjecture = record('fold-pattern', 'conjecture');
const proof = record('fold-proof', 'proof');
const absentProofSource = record('fold-proof-notes', 'source');
const empirical = edge('fold-trial', baseline, conjecture, 'empirical-support', provenance(notes, 'row 10'));
const unverifiedProof = edge('fold-proof-claim', proof, conjecture, 'claims-proof', provenance(absentProofSource, 'step 1'));

const lineage = record('ribbon-motion', 'claim');
const raw = record('ribbon-raw', 'dataset');
const derived = record('ribbon-summary', 'derivative');
const falsifier = record('ribbon-counterexample', 'falsifier');
const availableCode = record('ribbon-helper', 'code');
const missingCode = record('ribbon-transform', 'code');
const rawLink = edge('ribbon-input', lineage, raw, 'uses-input', provenance(ledger, 'sample 1'));
const derivedLink = edge('ribbon-derived', lineage, derived, 'derived-from', provenance(notes, 'transform entry 1'));
const falsifierLink = edge('ribbon-falsifier', lineage, falsifier, 'falsifier', provenance(ledger, 'sample 2'));
const missingCodeLink = edge('ribbon-missing-code', lineage, missingCode, 'uses-code', provenance(notes, 'transform entry 2'));
const unlocatedRaw = edge('ribbon-missing-primary', lineage, raw, 'empirical-support');

const selected = record('wind-window', 'claim');
const foreignSelected = record(selected.id, 'claim', { project: other });
const priorRun = record('wind-run', 'run');
const selectedRun = record('wind-run', 'run', { revision: 'r2', effectiveOn: cutoff, assertedOn: cutoff });
const selectedSource = record('wind-log', 'source', { revision: 'r2', effectiveOn: cutoff, assertedOn: cutoff });
const priorSource = record(selectedSource.id, 'source');
const unlinkedRun = record(selectedRun.id, 'run', { revision: 'r3', effectiveOn: cutoff, assertedOn: cutoff });
const unlinkedSource = record(selectedSource.id, 'source', { revision: 'r3', effectiveOn: cutoff, assertedOn: cutoff });
const foreignRun = record(selectedRun.id, 'run', { project: other, revision: selectedRun.revision });
const foreignSource = record(selectedSource.id, 'source', { project: other, revision: selectedSource.revision });
const priorLink = edge('wind-previous', selected, priorRun, 'produced-by', provenance(priorSource, 'run 1'));
const selectedLink = edge('wind-selected', selected, selectedRun, 'produced-by', provenance(selectedSource, 'run 2'), {
  effectiveOn: cutoff, assertedOn: cutoff, supersedes: priorLink.id,
});
const foreignLink = edge('wind-other', foreignSelected, foreignRun, 'produced-by', provenance(foreignSource, 'run 9'), {
  project: other,
});

const ambiguous = 'shared-short-name';
const snapshot = {
  schemaVersion: 1, kind: 'research-evidence-index',
  projects: [primary, other].map((id) => ({ id, from: start, through })),
  records: [
    ledger, notes, previewClaim, baseline, foreignPreviewClaim, foreignBaseline, foreignLedger,
    renamed, conflictingTable, unlocatedTable, dated, lateRecord, scoped, foreignScoped, foreignOnlyTable,
    conjecture, proof, lineage, raw, derived, falsifier, availableCode,
    selected, foreignSelected, priorRun, priorSource, selectedRun, selectedSource, unlinkedRun, unlinkedSource,
    foreignRun, foreignSource, record('unlinked-claim', 'claim'),
  ],
  aliases: [renamedAlias, approved, pending],
  links: [
    oldSupport, invalidBacklink, foreignSupport, locatedSupport, locatedConflict, noProvenance,
    datedNow, assertedLater, effectiveLater, scopedSupport, orphan, empirical, unverifiedProof,
    rawLink, derivedLink, falsifierLink, missingCodeLink, unlocatedRaw, priorLink, selectedLink, foreignLink,
  ],
};
const update = {
  schemaVersion: 1, kind: 'research-evidence-update', project: primary,
  records: [newTable], aliases: [addedAlias], links: [newConflict],
};
const snapshotBytes = bytes(snapshot);
const updateBytes = bytes(update);
const pin = sha(snapshotBytes);
const updatePin = sha(updateBytes);
const claimQuery = (claim, asOf = cutoff, project = primary) => ({ project, asOf, claim: ref(claim) });
const aliasQuery = (alias, asOf = cutoff, project = primary) => ({ project, asOf, alias });
const query = (input) => queryIndex(snapshotBytes, pin, bytes(input)).result;

function assertRows(actual, expected) {
  const key = (row) => canonicalBytes(row).toString('utf8');
  const ordered = (rows) => [...rows].sort((a, b) => key(a).localeCompare(key(b)));
  assert.deepEqual(ordered(actual), ordered(expected));
}

function assertLocated(result, claim, { links, sources, findings = [], superseded = [], alias = null }) {
  assert.equal(result.status, 'located');
  assert.deepEqual(ref(result.claim), ref(claim));
  assert.deepEqual(result.alias, alias);
  assertRows(result.links, links);
  assertRows(result.sources, sources);
  assertRows(result.findings, findings);
  assertRows(result.superseded, superseded);
}

function assertUnresolved(result, status) {
  assert.equal(result.status, status);
  assert.equal(result.alias, null);
  assert.deepEqual(result.links, []);
  assert.deepEqual(result.sources, []);
}

test('preview adds records, aliases and links without deleting originals; backlinks retain both sides of a conflict', () => {
  const preview = previewAdd(snapshotBytes, pin, updateBytes, updatePin);
  assert.deepEqual(previewAdd(snapshotBytes, pin, updateBytes, updatePin), preview);
  assert.equal(preview.snapshotSha256, pin);
  assert.equal(preview.updateSha256, updatePin);
  assert.equal(preview.candidateSha256, sha(canonicalBytes(preview.candidate)));
  assert.notEqual(preview.candidateSha256, pin);
  assert.equal(preview.candidate.schemaVersion, snapshot.schemaVersion);
  assert.equal(preview.candidate.kind, snapshot.kind);
  assertRows(preview.candidate.projects, snapshot.projects);
  for (const collection of ['records', 'aliases', 'links']) {
    assertRows(preview.candidate[collection], [...snapshot[collection], ...update[collection]]);
  }
  const backlinks = preview.backlinks.filter(({ target }) => (
    target.id === previewClaim.id && target.revision === previewClaim.revision
  ));
  assert.deepEqual(backlinks.map(({ target, linkIds }) => ({ target, linkIds: [...linkIds].sort() })), [
    { target: ref(previewClaim), linkIds: [oldSupport.id, newConflict.id].sort() },
  ]);
  assert.ok(preview.backlinks.every(({ linkIds }) => !linkIds.includes(foreignSupport.id)));

  const candidateBytes = Buffer.from(JSON.stringify(preview.candidate, null, 2));
  const candidatePin = sha(candidateBytes);
  assert.notEqual(candidatePin, preview.candidateSha256);
  const after = queryIndex(candidateBytes, candidatePin, bytes(aliasQuery(addedAlias.alias)));
  assert.equal(after.snapshotSha256, candidatePin);
  const findings = [{ linkId: invalidBacklink.id, reason: 'missing-provenance' }];
  assertLocated(after.result, previewClaim, {
    alias: aliasResult(addedAlias), links: [oldSupport, newConflict], sources: [baseline, previewClaim, ledger, newTable],
    findings,
  });
  assertLocated(query(claimQuery(previewClaim)), previewClaim, {
    links: [oldSupport], sources: [baseline, previewClaim, ledger], findings,
  });
  assertUnresolved(query(aliasQuery(addedAlias.alias)), 'unknown-claim');
  assert.deepEqual(snapshotBytes, bytes(snapshot));
  assert.deepEqual(updateBytes, bytes(update));
});

test('reviewed rename preserves conflicting located edges and excludes only the edge without provenance', () => {
  const expected = {
    links: [locatedSupport, locatedConflict], sources: [renamed, baseline, conflictingTable, ledger, notes],
    findings: [{ linkId: noProvenance.id, reason: 'missing-provenance' }],
  };
  assertLocated(query(aliasQuery(renamedAlias.alias)), renamed, { ...expected, alias: aliasResult(renamedAlias) });
  assertLocated(query(claimQuery(renamed)), renamed, expected);
});

test('an earlier as-of query excludes rows not yet asserted or not yet effective', () => {
  const sources = [dated, baseline, ledger];
  assertLocated(query(claimQuery(dated)), dated, { links: [datedNow], sources });
  assertLocated(query(claimQuery(dated, late)), dated, { links: [datedNow, assertedLater, effectiveLater], sources });
  assertUnresolved(query(claimQuery(lateRecord)), 'unknown-claim');
  assertUnresolved(query(claimQuery(lateRecord, late)), 'empty');
});

test('only reviewed aliases in the selected project resolve, and foreign endpoints do not repair local orphans', () => {
  assertLocated(query(aliasQuery(approved.alias)), scoped, {
    alias: aliasResult(approved), links: [scopedSupport], sources: [baseline, scoped, ledger],
    findings: [{ linkId: orphan.id, reason: 'orphan-endpoint' }],
  });
  assertUnresolved(query(aliasQuery(pending.alias)), 'unknown-claim');
  assertUnresolved(query(aliasQuery(approved.alias, cutoff, other)), 'unknown-claim');
  assertUnresolved(query(claimQuery(foreignScoped, cutoff, other)), 'empty');
});

test('empirical support stays empirical for a conjecture and a proof without its source is not accepted', () => {
  assertLocated(query(claimQuery(conjecture)), conjecture, {
    links: [empirical], sources: [baseline, conjecture, notes],
    findings: [{ linkId: unverifiedProof.id, reason: 'orphan-source' }],
  });
});

test('raw, derived and falsifier links retain their provenance; code cannot fill gaps in primary evidence', () => {
  assertLocated(query(claimQuery(lineage)), lineage, {
    links: [rawLink, derivedLink, falsifierLink], sources: [lineage, raw, derived, falsifier, ledger, notes],
    findings: [
      { linkId: missingCodeLink.id, reason: 'orphan-endpoint' },
      { linkId: unlocatedRaw.id, reason: 'missing-provenance' },
    ],
  });
});

test('same claim ID in two projects pins distinct run and source records; supersession is local and read-only', () => {
  const selectedBytes = bytes(claimQuery(selected));
  const beforeSelection = Buffer.from(selectedBytes);
  const prior = query(claimQuery(selected, start));
  assertLocated(prior, selected, { links: [priorLink], sources: [selected, priorRun, priorSource] });

  const selection = queryIndex(snapshotBytes, pin, selectedBytes);
  assert.deepEqual(Object.keys(selection).sort(), ['querySha256', 'result', 'resultSha256', 'snapshotSha256']);
  assertLocated(selection.result, selected, {
    links: [selectedLink], sources: [selected, selectedRun, selectedSource],
    superseded: [{ linkId: priorLink.id, supersededBy: selectedLink.id }],
  });
  assertLocated(query(claimQuery(foreignSelected, cutoff, other)), foreignSelected, {
    links: [foreignLink], sources: [foreignSelected, foreignRun, foreignSource],
  });
  assert.deepEqual(queryIndex(snapshotBytes, pin, selectedBytes), selection);
  assert.deepEqual(query(claimQuery(selected, start)), prior);
  assert.deepEqual(selectedBytes, beforeSelection);
  assert.deepEqual(snapshotBytes, bytes(snapshot));
});

test('exact byte digests bind snapshot, query and update; result and candidate digests are deterministic', () => {
  const queryBytes = bytes(claimQuery(selected));
  const first = queryIndex(snapshotBytes, pin, queryBytes);
  assert.deepEqual(queryIndex(snapshotBytes, pin, queryBytes), first);
  assert.equal(first.snapshotSha256, pin);
  assert.equal(first.querySha256, sha(queryBytes));
  assert.equal(first.resultSha256, sha(canonicalBytes(first.result)));

  const withNewline = (buffer) => Buffer.concat([buffer, Buffer.from('\n')]);
  const changedSnapshot = withNewline(snapshotBytes);
  assert.throws(() => queryIndex(changedSnapshot, pin, queryBytes));
  assert.throws(() => previewAdd(changedSnapshot, pin, updateBytes, updatePin));
  const changedPin = sha(changedSnapshot);
  assert.notEqual(changedPin, pin);
  const repinned = queryIndex(changedSnapshot, changedPin, queryBytes);
  assert.equal(repinned.snapshotSha256, changedPin);
  assert.equal(repinned.resultSha256, first.resultSha256);
  assert.deepEqual(repinned.result, first.result);

  const changedQuery = withNewline(queryBytes);
  const reserialized = queryIndex(snapshotBytes, pin, changedQuery);
  assert.notEqual(reserialized.querySha256, first.querySha256);
  assert.equal(reserialized.querySha256, sha(changedQuery));
  assert.equal(reserialized.resultSha256, first.resultSha256);
  assert.deepEqual(reserialized.result, first.result);

  const changedUpdate = withNewline(updateBytes);
  assert.throws(() => previewAdd(snapshotBytes, pin, changedUpdate, updatePin));
  const newUpdatePin = sha(changedUpdate);
  const preview = previewAdd(snapshotBytes, pin, updateBytes, updatePin);
  const repinnedPreview = previewAdd(snapshotBytes, pin, changedUpdate, newUpdatePin);
  assert.notEqual(newUpdatePin, updatePin);
  assert.deepEqual(repinnedPreview, { ...preview, updateSha256: newUpdatePin });
});

test('JSON inputs reject duplicate keys even when one occurrence uses a Unicode escape', () => {
  const duplicate = (key, escapedKey, value, original) => Buffer.from(
    original.toString('utf8').replace(`"${key}":`, `"${escapedKey}":${JSON.stringify(value)},"${key}":`),
  );
  const queryBytes = bytes(claimQuery(selected));
  const badQuery = duplicate('revision', String.raw`revision`, selected.revision, queryBytes);
  const badSnapshot = duplicate('schemaVersion', String.raw`schemaVersion`, 1, snapshotBytes);
  const badUpdate = duplicate('project', String.raw`project`, primary, updateBytes);
  assert.throws(() => queryIndex(snapshotBytes, pin, badQuery));
  assert.throws(() => queryIndex(badSnapshot, sha(badSnapshot), queryBytes));
  assert.throws(() => previewAdd(snapshotBytes, pin, badUpdate, sha(badUpdate)));
});

test('out-of-coverage cutoffs and unknown claims are not reported as known empty claims', () => {
  const unlinked = { id: 'unlinked-claim', revision: 'r1' };
  assertUnresolved(query(claimQuery(unlinked, '2024-12-31')), 'out-of-coverage');
  assertUnresolved(query(claimQuery(unlinked, '2026-01-01')), 'out-of-coverage');
  assertUnresolved(query(claimQuery({ id: unlinked.id, revision: 'absent' })), 'unknown-claim');
  assertUnresolved(query(claimQuery(unlinked)), 'empty');
});

test('two active reviewed targets for one alias do not lead to an arbitrary match', () => {
  const input = bytes(aliasQuery(ambiguous));
  const first = aliasRow(ambiguous, scoped);
  const second = aliasRow(ambiguous, renamed);
  const withTargets = (...targets) => {
    const variant = bytes({ ...snapshot, aliases: [...snapshot.aliases, ...targets] });
    return queryIndex(variant, sha(variant), input).result;
  };
  assert.deepEqual(withTargets(first).alias, aliasResult(first));
  assert.deepEqual(withTargets(second).alias, aliasResult(second));

  let result;
  try {
    result = withTargets(first, second);
  } catch {
    // Explicit ambiguity rejection is also fail-closed.
    return;
  }
  assertUnresolved(result, 'unknown-claim');
  assert.equal(result.claim, null);
});
