import { createHash } from 'node:crypto';

const byteLimit = 4096;
const slug = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*';
const role = '[A-Za-z][A-Za-z0-9]*(?:[ -][A-Za-z0-9]+)*';
const locator = `phases/${slug}\\.md#${slug}`;
const usageProfile = new RegExp(`^# [A-Za-z][A-Za-z0-9 -]*\nRoute: (${slug})\n(?:Owner: (${role})\n)?\n\\[Phase instructions\\]\\((${locator})\\)\n$`, 'u');
const phaseLocator = new RegExp(`^${locator}$`, 'u');
const roleName = new RegExp(`^${role}$`, 'u');

function pinnedText(bytes, pin, label) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > byteLimit) {
    throw new TypeError(`${label}: expected 1 to ${byteLimit} bytes in a Buffer`);
  }
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== pin) throw new Error(`${label}: SHA-256 pin mismatch`);
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

/** Review only the bounded synthetic profile. No inputs are edited or locators followed. */
export function checkWorkflowDocumentStewardship({ usageBytes, usageSha256, routeBytes, routeSha256 }) {
  const usage = pinnedText(usageBytes, usageSha256, 'usage document');
  const routeText = pinnedText(routeBytes, routeSha256, 'route record');
  const match = usageProfile.exec(usage);
  if (!match) throw new Error('usage document: expected one synthetic route and phase link, with optional owner');
  const [, route, owner, observedLocator] = match;
  const record = JSON.parse(routeText);
  if (!record || Object.keys(record).sort().join(',') !== 'accountableRole,currentLocator,route' ||
      record.route !== route || typeof record.currentLocator !== 'string' || !phaseLocator.test(record.currentLocator) ||
      typeof record.accountableRole !== 'string' || !roleName.test(record.accountableRole)) {
    throw new Error('route record: expected matching route, local current locator, and accountable role');
  }

  const stale = observedLocator !== record.currentLocator;
  return {
    route,
    evidence: { usageSha256, routeSha256 },
    phaseLink: {
      line: owner === undefined ? 4 : 5,
      observedLocator,
      state: stale ? 'stale' : 'current',
      proposedReplacementLocator: stale ? record.currentLocator : null,
    },
    ownership: {
      state: owner === undefined ? 'missing' : 'recorded',
      observedOwner: owner ?? null,
      proposedAccountableRole: owner === undefined ? record.accountableRole : null,
    },
    reviewStatus: stale || owner === undefined ? 'pending-review' : 'no-findings-in-scope',
    documentChanged: false,
    archived: false,
  };
}
