import { createHash } from 'node:crypto';

const text = value => typeof value === 'string' && value.length > 0 && value.length <= 120 &&
  value === value.trim() && !/[\p{Cc}\p{Cs}]/u.test(value);
const token = (kind, value) => text(value) && value.startsWith(`synthetic-${kind}:`) &&
  /^[a-z0-9-]{1,48}$/u.test(value.slice(`synthetic-${kind}:`.length));
const month = value => text(value) && /^\d{4}-(0[1-9]|1[0-2])$/u.test(value);
const rows = (value, predicate) => Array.isArray(value) && value.length <= 16 && value.every(predicate);
const distinct = (value, field) => new Set(value.map(row => row[field])).size === value.length;
const exact = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const affiliation = row => exact(row, 'month', 'orgId', 'locator') && month(row.month) &&
  token('org', row.orgId) && text(row.locator);

// Evidence and results are local declarations, not proof of real identities or authorization.
export function resolveCandidateWorks(profiles, works) {
  if (!rows(profiles, row => exact(row, 'profileId', 'name', 'affiliations') &&
      token('profile', row.profileId) && text(row.name) && rows(row.affiliations, affiliation)) ||
      !distinct(profiles, 'profileId')) throw new Error('Invalid synthetic profiles.');
  const byId = new Map(profiles.map(row => [row.profileId, row]));
  if (!rows(works, row => exact(row, 'workId', 'title', 'candidates', 'evidence') &&
      token('work', row.workId) && text(row.title) && rows(row.candidates, id => byId.has(id)) &&
      row.candidates.length > 0 && new Set(row.candidates).size === row.candidates.length &&
      (row.evidence === null || (exact(row.evidence, 'profileId', 'affiliation', 'locator') &&
        row.candidates.includes(row.evidence.profileId) && affiliation(row.evidence.affiliation) &&
        text(row.evidence.locator)))) || !distinct(works, 'workId')) throw new Error('Invalid synthetic work candidates.');

  const workLists = new Map(profiles.map(row => [row.profileId, []]));
  const unresolved = [];
  for (const work of works) {
    const { evidence } = work;
    if (evidence) {
      const { month, orgId } = evidence.affiliation;
      const organizations = id => new Set(byId.get(id).affiliations.filter(row => row.month === month).map(row => row.orgId));
      const targetOrganizations = organizations(evidence.profileId);
      if (targetOrganizations.size === 1 && targetOrganizations.has(orgId) &&
          work.candidates.every(id => id === evidence.profileId || !organizations(id).has(orgId))) {
        workLists.get(evidence.profileId).push(work.workId);
        continue;
      }
    }
    unresolved.push(work);
  }
  return { profiles: profiles.map(row => ({ ...row, workIds: workLists.get(row.profileId) })), unresolved };
}

const author = row => exact(row, 'authorId', 'profileId', 'name', 'claimedOrcid') &&
  token('author', row.authorId) && token('profile', row.profileId) && text(row.name) &&
  token('orcid', row.claimedOrcid);
const record = row => exact(row, 'orcid', 'profileId', 'name', 'publicAffiliation') &&
  token('orcid', row.orcid) && token('profile', row.profileId) && text(row.name) &&
  (row.publicAffiliation === null || affiliation(row.publicAffiliation));
const confirmation = row => exact(row, 'authorId', 'orcid', 'metadataSha256', 'locator') &&
  token('author', row.authorId) && token('orcid', row.orcid) && text(row.metadataSha256) &&
  /^[0-9a-f]{64}$/u.test(row.metadataSha256) && text(row.locator);

export function checkAuthorPreflight(metadataBytes, confirmations) {
  if (!(metadataBytes instanceof Uint8Array) || metadataBytes.byteLength < 1 || metadataBytes.byteLength > 16_384) {
    throw new Error('Expected 1–16384 author metadata bytes.');
  }
  const bytes = Buffer.from(metadataBytes);
  const metadataSha256 = createHash('sha256').update(bytes).digest('hex');
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const metadata = JSON.parse(source);
  if (`${JSON.stringify(metadata)}\n` !== source || !exact(metadata, 'schemaVersion', 'authors', 'publicRecords') ||
      metadata.schemaVersion !== 1 || !rows(metadata.authors, author) || !metadata.authors.length ||
      !distinct(metadata.authors, 'authorId') || !distinct(metadata.authors, 'profileId') ||
      !rows(metadata.publicRecords, record) || !distinct(metadata.publicRecords, 'orcid') ||
      !distinct(metadata.publicRecords, 'profileId') || !rows(confirmations, confirmation) ||
      !distinct(confirmations, 'authorId') || !confirmations.every(row => metadata.authors.some(a => a.authorId === row.authorId))) {
    throw new Error('Invalid synthetic author metadata or confirmation.');
  }
  const authors = metadata.authors.map(a => {
    const found = metadata.publicRecords.find(row => row.orcid === a.claimedOrcid);
    const publicMatch = !found ? 'not-found' : found.profileId === a.profileId && found.name === a.name ? 'match' : 'mismatch';
    const receipt = confirmations.find(row => row.authorId === a.authorId);
    const confirmationStatus = !receipt ? 'missing' :
      receipt.metadataSha256 === metadataSha256 && receipt.orcid === a.claimedOrcid ? 'current' : 'stale';
    const matched = publicMatch === 'match';
    const confirmed = matched && confirmationStatus === 'current';
    const publicAffiliation = matched ? found.publicAffiliation : null;
    return { authorId: a.authorId, claimedOrcid: a.claimedOrcid, publicMatch, confirmation: confirmationStatus,
      authorship: confirmed ? 'confirmed' : 'unconfirmed', resolvedOrcid: confirmed ? a.claimedOrcid : null,
      affiliation: publicAffiliation ? { status: 'public-claim', ...publicAffiliation } : { status: 'unknown' } };
  });
  return { metadataSha256, authors, status: authors.every(row => row.resolvedOrcid !== null) ?
    'author-confirmations-current' : 'author-review-pending' };
}

export function reconcileOrganization(claim, catalog) {
  if (!exact(claim, 'name', 'city', 'month') || !text(claim.name) || !text(claim.city) || !month(claim.month) ||
      !rows(catalog, row => exact(row, 'orgId', 'name', 'city', 'locator', 'aliases') &&
        token('org', row.orgId) && text(row.name) && text(row.city) && text(row.locator) &&
        rows(row.aliases, alias => exact(alias, 'name', 'from', 'through', 'locator') && text(alias.name) &&
          month(alias.from) && month(alias.through) && alias.from <= alias.through && text(alias.locator))) ||
      !distinct(catalog, 'orgId')) throw new Error('Invalid synthetic organization evidence.');
  const matches = [];
  for (const row of catalog) {
    if (row.city !== claim.city) continue;
    if (row.name === claim.name) matches.push({ orgId: row.orgId, basis: 'name-and-locality', locator: row.locator });
    else {
      const aliases = row.aliases.filter(alias => alias.name === claim.name && alias.from <= claim.month && claim.month <= alias.through);
      for (const alias of aliases) matches.push({ orgId: row.orgId, basis: 'dated-alias-and-locality', locator: alias.locator });
    }
  }
  return matches.length === 1 ? { status: 'resolved', ...matches[0] } :
    { status: 'unresolved', reason: matches.length ? 'conflicting-evidence' : 'no-supported-match' };
}
