import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
const briefFields = ['id', 'version', 'previousSha256', 'audience', 'registerOpening', 'uncertainty', 'disclosure'];
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && value.length === 64;
const isBoundedString = value => typeof value === 'string' && Buffer.byteLength(value) <= 1024;
const isText = value => isBoundedString(value) && Boolean(value.trim());
const openers = ['A first look at the route-board rehearsal.', 'What the route-board rehearsal found.'];

export function briefSha256(brief) {
  return sha256(JSON.stringify(briefFields.map(field => brief[field])));
}

function assertBrief(brief) {
  if (!brief || Object.keys(brief).length !== briefFields.length ||
      !briefFields.every(field => Object.hasOwn(brief, field)) ||
      !['id', 'audience', 'registerOpening'].every(field => isText(brief[field])) ||
      !['uncertainty', 'disclosure'].every(field => isBoundedString(brief[field])) ||
      !Number.isSafeInteger(brief.version) || brief.version < 1 ||
      !(brief.previousSha256 === null || isDigest(brief.previousSha256))) {
    throw new TypeError('Expected a bounded, versioned editorial brief.');
  }
}

export function checkEditorialProfile({ exemplars, permits, original, revision, originalApproval, revisionApproval }) {
  assertBrief(original);
  assertBrief(revision);
  if (!Array.isArray(exemplars) || exemplars.length > 3 ||
      !Array.isArray(permits) || permits.length > 3) {
    throw new TypeError('Expected at most three local exemplars and permits.');
  }
  const permitted = new Map();
  for (const permit of permits) {
    if (!isText(permit?.id) || !isDigest(permit.sha256) || permitted.has(permit.id)) {
      throw new TypeError('Invalid or duplicate exemplar permit.');
    }
    permitted.set(permit.id, permit.sha256);
  }
  const proposedRules = [];
  const excludedExemplars = [];
  const seen = new Set();
  for (const exemplar of exemplars) {
    if (!isText(exemplar?.id) || !isText(exemplar.text) || !isText(exemplar.proposedRule) || seen.has(exemplar.id)) {
      throw new TypeError('Invalid or duplicate exemplar.');
    }
    const { id } = exemplar;
    seen.add(id);
    const sha256OfExemplar = sha256(exemplar.text);
    if (!permitted.has(id)) excludedExemplars.push({ id, reason: 'no-permission' });
    else if (permitted.get(id) !== sha256OfExemplar) excludedExemplars.push({ id, reason: 'stale-permission' });
    else proposedRules.push({ rule: exemplar.proposedRule, source: { id, sha256: sha256OfExemplar } });
  }

  const originalSha256 = briefSha256(original);
  const revisionSha256 = briefSha256(revision);
  const approves = (approval, hash) => approval?.decision === 'approved' &&
    isText(approval.authorId) && approval.briefSha256 === hash;
  const originalApproved = approves(originalApproval, originalSha256);
  const revisionApproved = approves(revisionApproval, revisionSha256) && revisionApproval.authorId === originalApproval?.authorId;
  const findings = [];
  if (!originalApproved) findings.push('original-approval-required');
  if (!isText(original.uncertainty) || !isText(original.disclosure)) findings.push('original-protection-required');
  if (!revisionApproved) findings.push('revision-approval-required');
  if (original.version !== 1 || original.previousSha256 !== null || revision.id !== original.id ||
      revision.version !== original.version + 1 || revision.previousSha256 !== originalSha256) {
    findings.push('revision-chain-mismatch');
  }
  if (revision.audience !== original.audience) findings.push('audience-changed');
  if (!openers.includes(original.registerOpening) || !openers.includes(revision.registerOpening)) {
    findings.push('register-opening-out-of-scope');
  }
  if (revision.uncertainty !== original.uncertainty) findings.push('frozen-uncertainty-changed');
  if (revision.disclosure !== original.disclosure) findings.push('frozen-disclosure-changed');

  return {
    proposedRules,
    excludedExemplars,
    originalSha256,
    revisionSha256,
    originalApproved,
    revisionApproved,
    findings,
    acceptedBrief: findings.length ? null : { ...revision },
  };
}

export function syntheticCase() {
  const original = {
    id: 'route-board-outreach',
    version: 1,
    previousSha256: null,
    audience: 'Neighborhood newsletter readers',
    registerOpening: openers[0],
    uncertainty: 'The rehearsal suggests a shorter wait; the effect remains uncertain.',
    disclosure: 'This was a fictional rehearsal, not a field trial.',
  };
  const originalSha256 = '789f202787b84d465fa843c9daf638f31d122b684a69597bd57e19f455b77bd8';
  return {
    exemplars: [
      {
        id: 'finding-first',
        text: 'Start with the finding, then explain what remains unknown.',
        proposedRule: 'Lead with the finding and state what is unknown.',
      },
      {
        id: 'plain-language',
        text: 'Use everyday words before introducing technical terms.',
        proposedRule: 'Use a plain-language lead-in to technical terms.',
      },
      {
        id: 'certainty-pitch',
        text: 'Describe every preliminary finding as definitive.',
        proposedRule: 'Present preliminary findings as definitive.',
      },
    ],
    permits: [
      { id: 'finding-first', sha256: '4d056c37a140e8ac09fb7a873cdd5b902697c95a47b8baf9576452e2aa2f9ca4' },
      { id: 'plain-language', sha256: '2bcfe3b2a62a9ec0b2fccd170b6f9a7455775d7fe6de314636f6dfc929d282c8' },
    ],
    original,
    revision: {
      ...original,
      version: 2,
      previousSha256: originalSha256,
      registerOpening: openers[1],
    },
    originalApproval: { authorId: 'fictional-author', decision: 'approved', briefSha256: originalSha256 },
    revisionApproval: {
      authorId: 'fictional-author', decision: 'approved',
      briefSha256: 'eda7ba5d25ef7e1b669dc33f22013c4746fbddcacf1c81bd4f9ce0131ed43691',
    },
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 2) {
    console.error('This checker runs the bundled fictional case only; supply no arguments.');
    process.exitCode = 2;
  } else {
    const result = checkEditorialProfile(syntheticCase());
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.acceptedBrief ? 0 : 1;
  }
}
