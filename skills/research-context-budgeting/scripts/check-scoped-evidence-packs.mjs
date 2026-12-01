import { resolvePin, sha256 } from './check-context-budget-and-fidelity.mjs';

const text = value => typeof value === 'string' && value.trim() !== '';
const count = value => Number.isSafeInteger(value) && value >= 0;
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const encode = value => Buffer.from(JSON.stringify(value), 'utf8');

// The caller supplies trusted scope grants, not grants inferred from source text.
function passageFor({ grants, excerpts, asOf }, scope, id, claimId) {
  const grant = grants.get(id);
  if (!grant || grant.scope !== scope) return { reason: 'not-permitted' };
  const { sourceId, revision, locator, sha256: digest, role, reviewedThrough, claimIds } = grant;
  if (![sourceId, revision, locator].every(text) || !count(reviewedThrough) ||
      !['support', 'limitation', 'context'].includes(role) ||
      typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest) ||
      !Array.isArray(claimIds) || !claimIds.every(text)) return { reason: 'invalid-grant' };
  const anchor = { passageId: id, sourceId, revision, locator, sha256: digest };
  if (role === 'support' && !claimIds.includes(claimId)) return { reason: 'unmapped-claim', anchor };
  const bytes = resolvePin(excerpts, { id, sha256: digest });
  if (!bytes?.length) return { reason: 'missing-or-changed-passage', anchor };
  let excerpt;
  try { excerpt = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { return { reason: 'invalid-utf8-passage', anchor }; }
  return { anchor, role, freshness: asOf > reviewedThrough ? 'stale' : 'current', excerpt, bytes: bytes.length };
}

function normalize(module) {
  const { id, budget, paragraphs } = module;
  if (!text(id) || !count(budget) || !Array.isArray(paragraphs) || !paragraphs.length) {
    throw new TypeError('Expected a subsection ID, byte budget and paragraph plan');
  }
  const paragraphIds = new Set();
  return { id, budget, paragraphs: paragraphs.map(({ id: pid, intent, claimId, evidence }) => {
    if (![pid, intent, claimId].every(text) || paragraphIds.has(pid) || !Array.isArray(evidence)) {
      throw new TypeError('Invalid or duplicate paragraph plan');
    }
    paragraphIds.add(pid);
    const passageIds = new Set();
    return { id: pid, intent, claimId, evidence: evidence.map(({ passageId, tier, required }) => {
      if (!text(passageId) || passageIds.has(passageId) || !text(tier) || typeof required !== 'boolean') {
        throw new TypeError('Invalid or duplicate paragraph passage');
      }
      passageIds.add(passageId);
      return { passageId, tier, required };
    }) };
  }) };
}

export function writerPacks({ modules, grants, excerpts, asOf, previous = new Map() }) {
  if (!count(asOf)) throw new RangeError('Expected a nonnegative freshness tick');
  const plans = modules.map(normalize).sort((a, b) => order(a.id, b.id));
  if (new Set(plans.map(({ id }) => id)).size !== plans.length) throw new TypeError('Duplicate subsection ID');
  const records = plans.map(plan => {
    const { id, budget } = plan;
    const paragraphs = plan.paragraphs.map(({ id, intent, claimId }) =>
      ({ id, intent, claimId, retained: [], omissions: [] }));
    const candidates = plan.paragraphs.flatMap(({ claimId, evidence }, index) =>
      evidence.map(candidate => ({ ...candidate, claimId, paragraph: paragraphs[index] })));
    let usedBytes = 0;
    let blocked = false;
    for (const required of [true, false]) {
      for (const candidate of candidates.filter(row => row.required === required)) {
        const { passageId, tier, claimId, paragraph } = candidate;
        const found = passageFor({ grants, excerpts, asOf }, id, passageId, claimId);
        const reason = found.reason ?? (found.bytes > budget - usedBytes ?
          (required ? 'required-over-budget' : 'trimmed-optional') : null);
        if (reason) {
          paragraph.omissions.push({ tier, required, reason, ...(found.anchor ? { anchor: found.anchor } : {}),
            ...(found.bytes !== undefined ? { bytes: found.bytes } : {}) });
          blocked ||= required;
        } else {
          usedBytes += found.bytes;
          paragraph.retained.push({ tier, required, ...found });
        }
      }
    }
    if (blocked) {
      usedBytes = 0;
      for (const p of paragraphs) {
        for (const { tier, required, anchor } of p.retained) {
          p.omissions.push({ tier, required, anchor, reason: 'withheld-required-blocker' });
        }
        p.retained = [];
      }
    }
    for (const p of paragraphs) {
      p.gaps = p.retained.some(row => row.role === 'support' && row.freshness === 'current') ? [] : ['support-gap'];
    }
    const record = { schemaVersion: 1, id, budget, usedBytes, paragraphs,
      status: blocked ? 'blocked' : paragraphs.some(p => p.gaps.length) ? 'unresolved' : 'ready' };
    return { ...record, digest: sha256(encode([plan, record])) };
  });
  const digests = new Map(records.map(({ id, digest }) => [id, digest]));
  const invalidated = [...previous.keys()].filter(id => digests.get(id) !== previous.get(id)).sort(order);
  return { records, digests, invalidated, jsonl: records.map(row => `${JSON.stringify(row)}\n`).join('') };
}

export function questionPack({ scope, claims, grants, excerpts, asOf }) {
  if (!text(scope) || !count(asOf)) throw new TypeError('Expected a scope and freshness tick');
  return claims.map(({ id, passageIds }) => {
    if (!text(id) || !Array.isArray(passageIds) || !passageIds.every(text)) throw new TypeError('Invalid claim request');
    const citations = [];
    for (const passageId of new Set(passageIds)) {
      const found = passageFor({ grants, excerpts, asOf }, scope, passageId, id);
      if (!found.reason) citations.push(found);
    }
    const hasSupport = citations.some(row => row.role === 'support' && row.freshness === 'current');
    return { id, status: hasSupport ? 'mapped-current-support' : 'abstain', citations };
  });
}
