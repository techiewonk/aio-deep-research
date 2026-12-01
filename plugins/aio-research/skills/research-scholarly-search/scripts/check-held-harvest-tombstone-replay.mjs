import { createHash } from 'node:crypto';

const MAX_BYTES = 64 * 1024;
const MAX_ROWS = 100;
const SHA256 = /^[a-f0-9]{64}$/;

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function exact(value, keys, label) {
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)),
  `Invalid ${label} shape`);
}

function readHeld(input, label) {
  requireThat(Buffer.isBuffer(input?.bytes) && input.bytes.length <= MAX_BYTES &&
    typeof input.sha256 === 'string' && input.sha256.length === 64 && SHA256.test(input.sha256),
  `Invalid ${label} bytes or pin`);
  const sha256 = createHash('sha256').update(input.bytes).digest('hex');
  requireThat(sha256 === input.sha256, `Mismatched ${label} pin`);
  return { sha256, value: JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input.bytes)) };
}

const token = value => typeof value === 'string' && value.length <= 128 &&
  /^[A-Za-z0-9]/.test(value) && !/[^A-Za-z0-9._:-]/.test(value);
const date = value => {
  if (typeof value !== 'string' || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
};

function validateBatch(batch) {
  exact(batch, ['source', 'page', 'capturedOn', 'parentSha256', 'requestedCursor', 'nextCursor', 'rows'], 'batch');
  requireThat(token(batch.source) && date(batch.capturedOn) && (batch.nextCursor === null || token(batch.nextCursor)) &&
    Array.isArray(batch.rows) && batch.rows.length <= MAX_ROWS, 'Invalid batch metadata or row count');
  for (const row of batch.rows) {
    const live = row?.kind === 'metadata';
    exact(row, live ? ['id', 'kind', 'sourceDate', 'title'] : ['id', 'kind', 'sourceDate'], 'row');
    requireThat(token(row.id) && (live || row.kind === 'deleted') && date(row.sourceDate) &&
      row.sourceDate <= batch.capturedOn && (!live || (typeof row.title === 'string' &&
      row.title.trim().length > 0 && row.title.length <= 256)), 'Invalid metadata or tombstone row');
  }
}

// Only processes caller-provided bytes. Each resume starts from the original pinned first batch.
export function replayHeldHarvest({ first, second, expiry }) {
  const batches = [readHeld(first, 'first batch')];
  const initial = batches[0].value;
  validateBatch(initial);
  requireThat(initial.page === 1 && initial.parentSha256 === null && initial.requestedCursor === null,
    'Invalid first batch checkpoint');
  if (second !== undefined) {
    const held = readHeld(second, 'second batch');
    const batch = held.value;
    validateBatch(batch);
    requireThat(batch.page === 2 && batch.source === initial.source && batch.parentSha256 === batches[0].sha256 &&
      initial.nextCursor !== null && batch.requestedCursor === initial.nextCursor &&
      batch.nextCursor !== initial.nextCursor && batch.capturedOn >= initial.capturedOn, 'Second batch does not match checkpoint');
    batches.push(held);
  }

  const { sha256: lastBatchSha256, value: last } = batches.at(-1);
  let expired = null;
  if (expiry !== undefined) {
    const held = readHeld(expiry, 'expiry receipt');
    const receipt = held.value;
    exact(receipt, ['source', 'afterPage', 'batchSha256', 'cursor', 'observedOn', 'status'], 'expiry receipt');
    requireThat(last.page === 2 && last.nextCursor !== null && receipt.source === last.source &&
      receipt.afterPage === last.page && receipt.batchSha256 === lastBatchSha256 && receipt.cursor === last.nextCursor &&
      date(receipt.observedOn) && receipt.observedOn >= last.capturedOn && receipt.status === 'expired',
    'Expiry receipt does not match checkpoint');
    expired = { ...receipt, sha256: held.sha256 };
  }

  const records = new Map();
  for (const { value: batch, sha256 } of batches) {
    for (const row of batch.rows) {
      const record = records.get(row.id) ?? { source: batch.source, id: row.id, current: null, history: [] };
      const prior = record.current;
      let decision = 'applied';
      if (row.kind === 'metadata' && prior?.kind === 'deleted') decision = 'suppressed-by-tombstone';
      else if (prior && prior.kind === row.kind && prior.sourceDate === row.sourceDate) {
        requireThat(prior.title === row.title, 'Conflicting metadata for the same source date');
        decision = 'repeat';
      } else if (prior && prior.kind === row.kind && prior.sourceDate > row.sourceDate) decision = 'older';
      const observation = { ...row, page: batch.page, capturedOn: batch.capturedOn, sha256, decision };
      record.history.push(observation);
      if (decision === 'applied') record.current = observation;
      records.set(row.id, record);
    }
  }

  return {
    source: initial.source,
    batchSha256s: batches.map(batch => batch.sha256),
    records: [...records.values()],
    complete: last.nextCursor === null,
    resume: {
      afterPage: last.page,
      lastBatchSha256,
      savedCursor: last.nextCursor,
      state: expired ? 'expired' : last.nextCursor === null ? 'terminal' : 'pending',
      expiry: expired,
    },
  };
}
