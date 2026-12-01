import { createHash } from 'node:crypto';
import { replayHeldHarvest } from './check-held-harvest-tombstone-replay.mjs';

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, required, optional = []) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    required.every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}

const list = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 256 && value.trim().length > 0 && !/[\x00-\x1f\x7f]/.test(value);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const key = (...parts) => JSON.stringify(parts);

function readHeld(input) {
  const { bytes, sha256 } = input;
  requireThat(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 64 * 1024 &&
    typeof sha256 === 'string' && digest(bytes) === sha256, 'Invalid held bytes or pin');
  const value = JSON.parse(bytes.toString('utf8'));
  requireThat(bytes.equals(Buffer.from(JSON.stringify(value) + '\n')), 'Expected compact UTF-8 JSON and LF');
  return value;
}

export function replayHeldTopicFacets(input) {
  const held = readHeld(input);
  requireThat(fields(held, ['branches']) && list(held.branches, 1, 4), 'Invalid facet replay');
  const branchIds = new Set();
  const branches = held.branches.map(branch => {
    requireThat(fields(branch, ['id', 'pages']) && token(branch.id) && !branchIds.has(branch.id) &&
      list(branch.pages, 1, 2), 'Invalid facet branch');
    branchIds.add(branch.id);
    const works = new Map();
    const topics = new Map();
    const cursors = new Set();
    let nextCursor = null;
    for (const [i, page] of branch.pages.entries()) {
      requireThat(fields(page, ['number', 'cursor', 'nextCursor', 'rows']) && page.number === i + 1 &&
        page.cursor === nextCursor && (i === 0 || nextCursor !== null) &&
        (page.nextCursor === null || (token(page.nextCursor) && !cursors.has(page.nextCursor))) &&
        list(page.rows, 0, 100), 'Invalid facet page or cursor chain');
      nextCursor = page.nextCursor;
      cursors.add(nextCursor);
      for (const row of page.rows) {
        requireThat(fields(row, ['id', 'title', 'authors', 'doi', 'topics'], ['open_access']) &&
          token(row.id) && text(row.title) && list(row.authors, 1, 16) &&
          row.authors.every(author => fields(author, ['id', 'display_name']) && token(author.id) && text(author.display_name)) &&
          (row.doi === null || (text(row.doi) && /^10\.\d{4,9}\/\S+$/.test(row.doi))) &&
          (!Object.hasOwn(row, 'open_access') || typeof row.open_access === 'boolean') &&
          list(row.topics, 0, 16) && row.topics.every(text), 'Invalid facet row');
        const mapped = { nativeId: row.id, title: row.title, doi: row.doi,
          authors: row.authors.map(({ id, display_name }) => ({ nativeId: id, displayName: display_name })),
          openAccess: Object.hasOwn(row, 'open_access') ? row.open_access : null };
        const prior = works.get(row.id);
        requireThat(!prior || key(prior) === key(mapped), 'Conflicting metadata for native work');
        works.set(row.id, mapped);
        for (const topic of row.topics) {
          if (!topics.has(topic)) topics.set(topic, new Set());
          topics.get(topic).add(row.id);
        }
      }
    }
    const groups = [...topics].map(([topic, ids]) => ({ topic, count: ids.size, nativeIds: [...ids] }));
    return { id: branch.id, state: nextCursor === null ? 'complete' : 'partial', nextCursor,
      uniqueWorks: works.size, topicMemberships: groups.reduce((sum, group) => sum + group.count, 0),
      groups, works: [...works.values()] };
  });
  return { sha256: input.sha256, branches };
}

const LICENSE = /^[A-Za-z0-9][A-Za-z0-9.-]{0,63}$/;
const licenseCode = value => typeof value === 'string' && LICENSE.test(value);

export function reconcileHeldRepository({ first, second, licenses }) {
  const harvest = replayHeldHarvest({ first, second });
  const sidecar = readHeld(licenses);
  requireThat(fields(sidecar, ['batchSha256s', 'permit', 'observations']) &&
    list(sidecar.batchSha256s, 2, 2) && key(sidecar.batchSha256s) === key(harvest.batchSha256s) &&
    list(sidecar.permit, 0, 16) && sidecar.permit.every(licenseCode) &&
    new Set(sidecar.permit).size === sidecar.permit.length && list(sidecar.observations, 0, 200),
  'Invalid license policy or batch binding');
  const observations = new Map();
  for (const row of sidecar.observations) {
    requireThat(fields(row, ['page', 'id', 'sourceDate', 'license']) && (row.page === 1 || row.page === 2) &&
      token(row.id) && typeof row.sourceDate === 'string' && licenseCode(row.license), 'Invalid license observation');
    const id = key(row.page, row.id, row.sourceDate);
    requireThat(!observations.has(id), 'Duplicate sidecar observation');
    observations.set(id, row.license);
  }
  const used = new Set(), withdrawals = [], duplicates = [], revisions = [], licenseChanges = [], manifest = [];
  for (const { id, history, current } of harvest.records) {
    let prior;
    const perDate = new Map();
    for (const row of history) {
      if (row.kind === 'deleted') continue;
      const observation = key(row.page, id, row.sourceDate);
      const license = observations.get(observation);
      requireThat(license !== undefined, 'Missing license observation');
      used.add(observation);
      requireThat(!perDate.has(row.sourceDate) || perDate.get(row.sourceDate) === license,
        'Conflicting license for the same native revision');
      perDate.set(row.sourceDate, license);
      if (row.decision === 'repeat') duplicates.push({ id, page: row.page, sourceDate: row.sourceDate });
      if (row.decision !== 'applied') continue;
      const version = { sourceDate: row.sourceDate, license };
      if (prior) {
        revisions.push({ id, from: prior.sourceDate, to: version.sourceDate });
        if (prior.license !== license) licenseChanges.push({ id, from: prior, to: version });
      }
      prior = version;
    }
    if (current.kind === 'deleted') withdrawals.push({ id, sourceDate: current.sourceDate });
    else if (sidecar.permit.includes(prior.license)) manifest.push({ id, sourceDate: current.sourceDate,
      license: prior.license, batchSha256: current.sha256 });
  }
  requireThat(used.size === observations.size, 'Unmatched license observation');
  return { source: harvest.source, batchSha256s: harvest.batchSha256s, licenseSha256: licenses.sha256,
    exhaustive: harvest.complete, resume: harvest.resume, withdrawals, revisions, duplicates, licenseChanges, manifest };
}
