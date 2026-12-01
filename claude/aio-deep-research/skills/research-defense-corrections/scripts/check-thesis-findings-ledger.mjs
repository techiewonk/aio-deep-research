// Synthetic findings intake only. Never reads source artifacts or executes a closure check.
const text = (value, label, max = 1024) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new TypeError(`Invalid ${label}`);
  }
  return value;
};

const digest = (value, label) => {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/u.test(value) || value.length !== 64) {
    throw new TypeError(`Invalid ${label}`);
  }
  return value;
};

const record = (value, label) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`Invalid ${label}`);
  }
  return value;
};

export function buildFindingsLedger(input) {
  const { round, thesisSha256, findings } = record(input, 'ledger input');
  text(round, 'round', 128);
  digest(thesisSha256, 'thesis digest');
  if (!Array.isArray(findings) || findings.length > 128) throw new TypeError('Invalid findings list');

  const entries = new Map();
  for (const item of findings) {
    const { id, kind, locator, owner, closureCheck, source, request } = record(item, 'finding');
    text(id, 'finding id', 128);
    text(locator, 'thesis locator');
    text(owner, 'owner', 128);
    const { inspect, expect } = record(closureCheck, 'closure check');
    text(inspect, 'closure inspection');
    text(expect, 'expected observation');

    if (kind !== 'finding' && kind !== 'committee-request') throw new TypeError('Invalid finding kind');
    const { channel, artifactSha256, sourceLocator } = record(source, 'source');
    const validChannel = kind === 'finding' ? ['self-review', 'build'].includes(channel) : channel === 'committee';
    if (!validChannel) throw new TypeError('Invalid source channel for finding kind');
    digest(artifactSha256, 'source digest');
    text(sourceLocator, 'source locator');

    const entry = { id, kind, locator, owner, closureCheck: { inspect, expect }, status: 'open', sources: [] };
    if (kind === 'committee-request') {
      const { text: requestText, ruleId } = record(request, 'committee request');
      entry.request = { text: text(requestText, 'request text'), ruleId: text(ruleId, 'rule id', 128) };
    } else if (request !== undefined) {
      throw new TypeError('Ordinary finding cannot carry committee request');
    }

    const key = JSON.stringify([kind, id, locator]);
    const details = JSON.stringify(entry);
    if (!entries.has(key)) entries.set(key, { entry, details, sources: new Set() });
    const existing = entries.get(key);
    if (existing.details !== details) throw new TypeError(`Conflicting records for finding ${id}`);
    const sourceKey = JSON.stringify([channel, artifactSha256, sourceLocator]);
    if (!existing.sources.has(sourceKey)) {
      existing.sources.add(sourceKey);
      existing.entry.sources.push({ channel, artifactSha256, sourceLocator });
    }
  }

  return { round, thesisSha256, findings: [...entries.values()].map(({ entry }) => entry) };
}
