import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

const assets = new URL('../assets/', import.meta.url);
// The worklist cannot authorize a different corpus, even if it names a valid digest.
const bundledEvidenceSha256 = '6ca0daccda8968834a8fbc46f169dc5d1fbda47de9c99b6c11d729b8d7b37688';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const maxBytes = 16 * 1024;
const decisionKey = ({ issue, version }) => JSON.stringify([issue, version]);
const exactFields = (value, fields) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
const boundedNote = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 400;

async function readBounded(stream) {
  let size = 0;
  const chunks = [];
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Input exceeds 16 KiB.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

function parseWorklist(bytes) {
  let text;
  let parsed;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Expected a UTF-8 JSON worklist.');
  }
  // After syntax validation, tokenize strings and delimiters so escaped spellings
  // of the same property cannot silently overwrite a decision field.
  const frames = [];
  for (const token of text.matchAll(/("(?:[^"\\]|\\.)*")\s*(:)?|[{}\[\]]/g)) {
    switch (token[0]) {
      case '{': frames.push(new Set()); break;
      case '[': frames.push(null); break;
      case '}': case ']': frames.pop(); break;
      default:
        if (token[2]) {
          const key = JSON.parse(token[1]);
          if (frames.at(-1).has(key)) throw new Error('Duplicate JSON object key in worklist.');
          frames.at(-1).add(key);
        }
    }
    if (frames.length > 3) throw new Error('Worklist nesting exceeds the contract.');
  }
  return parsed;
}

const countUnits = rows => new Set(rows.map(({ unit }) => unit).filter(unit => unit !== null)).size;

function coverage(groups, rows) {
  return groups.map(group => {
    const records = rows.filter(row => row.group === group);
    return { group, state: records.length ? 'observed-in-sample' : 'unknown',
      observedRecords: records.length, confirmedDistinctUnits: countUnits(records) };
  });
}

function handoff(evidence, worklist, evidenceSha256) {
  const { records, expectedGroups } = evidence;
  const byIssueVersion = new Map();
  let codedMentions = 0;
  for (const { mentions, ...record } of records) {
    for (const mention of mentions) {
      const key = decisionKey({ issue: mention.issue, version: record.version });
      if (!byIssueVersion.has(key)) byIssueVersion.set(key, []);
      byIssueVersion.get(key).push({ ...record, ...mention });
      codedMentions++;
    }
  }
  if (!exactFields(worklist, ['schemaVersion', 'evidenceSha256', 'decisions']) || worklist.schemaVersion !== 1 ||
      !Array.isArray(worklist.decisions)) throw new Error('Expected a version 1 decision worklist.');
  if (worklist.evidenceSha256 !== evidenceSha256) throw new Error('Worklist must pin the exact bundled evidence SHA-256.');

  const seen = new Set();
  const items = worklist.decisions.map(decision => {
    if (!exactFields(decision, ['issue', 'version', 'ownerRole', 'rationale', 'proposal', 'nextCheck']) ||
        typeof decision.issue !== 'string' || typeof decision.version !== 'string' ||
        !['accessibility-review', 'export-maintenance', 'interface-review'].includes(decision.ownerRole) ||
        ![decision.rationale, decision.proposal, decision.nextCheck].every(boundedNote)) {
      throw new Error('Each decision needs a bundled issue/version, an owner role and bounded synthetic notes.');
    }
    const key = decisionKey(decision);
    if (seen.has(key)) throw new Error('Duplicate issue/version decision key.');
    seen.add(key);
    const rows = byIssueVersion.get(key);
    if (!rows) throw new Error('Decision issue/version does not resolve to bundled evidence.');
    const supporting = rows.filter(row => row.stance === 'support');
    const contrary = rows.filter(row => row.stance === 'contrary');
    const uniqueRecords = [...new Map(rows.map(row => [row.locator, row])).values()];
    return {
      ...decision,
      status: 'proposed-unverified',
      frequency: { records: uniqueRecords.length, mentions: rows.length, confirmedDistinctUnits: countUnits(rows),
        supportingMentions: supporting.length, confirmedDistinctSupportingUnits: countUnits(supporting),
        contraryMentions: contrary.length, confirmedDistinctContraryUnits: countUnits(contrary),
        unlinkedMentions: rows.filter(row => row.unit === null).length },
      conflictingEvidence: supporting.length > 0 && contrary.length > 0,
      groupCoverage: coverage(expectedGroups, uniqueRecords),
      evidence: rows.map(({ locator, group, stance, severity, note }) => ({ locator, group, stance, reportedSeverity: severity, note }))
    };
  });
  if (seen.size !== byIssueVersion.size) throw new Error('A bundled issue/version is missing from the decision worklist.');
  return {
    sample: { records: records.length, codedMentions, confirmedDistinctUnits: countUnits(records),
      unlinkedRecords: records.filter(row => row.unit === null).length, samplingLimit: evidence.samplingLimit,
      groupCoverage: coverage(expectedGroups, records) },
    items
  };
}

try {
  const args = process.argv.slice(2);
  if (args.length && !(args.length === 1 && args[0] === '--stdin')) {
    throw new Error('Usage: check-feedback-triage-handoff.mjs [--stdin]');
  }
  const evidenceBytes = await readBounded(createReadStream(new URL('feedback-triage-records.json', assets)));
  const evidenceSha256 = sha256(evidenceBytes);
  if (evidenceSha256 !== bundledEvidenceSha256) throw new Error('Bundled synthetic evidence SHA-256 mismatch.');
  const evidence = JSON.parse(evidenceBytes);
  const worklistBytes = await readBounded(args.length ? process.stdin : createReadStream(new URL('feedback-triage-worklist.json', assets)));
  const result = handoff(evidence, parseWorklist(worklistBytes), evidenceSha256);
  console.log(JSON.stringify({ schemaVersion: 1, status: 'synthetic-handoff-checked', evidenceRevision: evidence.revision,
    evidenceSha256, worklistSha256: sha256(worklistBytes), ...result,
    scope: 'Selected synthetic records only. Item order is worklist order, not a computed priority. No population prevalence or verified fix.' }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
