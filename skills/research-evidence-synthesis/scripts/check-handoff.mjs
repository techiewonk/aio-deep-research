import { createHash } from 'node:crypto';

const fail = message => { throw new Error(message); };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 512 && value.length > 0 && value === value.trim();
const list = value => Array.isArray(value) && value.length > 0 && value.length <= 128;
const fields = (value, names) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
const definitionFields = ['measure', 'unit', 'window'];
const definitionKey = evidence => JSON.stringify(definitionFields.map(field => evidence.definition[field]));

function parseInput(bytes) {
  let json, input;
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    input = JSON.parse(json);
  } catch {
    fail('Expected valid UTF-8 JSON.');
  }
  // The syntax is already checked. Walk the structural tokens and decoded key names
  // in the original text, before any decisions use the last-wins parsed object.
  const stack = [];
  for (const [token, key] of json.matchAll(/"(?:[^"\\]|\\[\s\S])*"([ \t\r\n]*:)?|[{}\[\]]/g)) {
    if (token === '{' || token === '[') {
      if (stack.length >= 32) fail('JSON nesting exceeds 32 levels.');
      stack.push(token === '{' ? new Set() : null);
    } else if (token === '}' || token === ']') {
      stack.pop();
    } else if (key) {
      const name = JSON.parse(token.slice(0, -key.length));
      const seen = stack.at(-1);
      if (seen.has(name)) fail('Duplicate JSON key in synthesis handoff.');
      seen.add(name);
    }
  }
  return input;
}

function check(input) {
  if (!fields(input, ['kind', 'schemaVersion', 'evidence', 'proposal']) ||
      input.kind !== 'evidence-synthesis-handoff' || input.schemaVersion !== 1 ||
      !list(input.evidence) || input.evidence.length < 2) fail('Expected a version 1 synthesis handoff with 2–128 evidence rows.');

  const byId = new Map();
  const anchors = new Set();
  for (const [index, row] of input.evidence.entries()) {
    if (!fields(row, ['id', 'sourceId', 'sourceSha256', 'locator', 'definition', 'reportedDirection', 'reportedResult']) ||
        !id(row.id) || byId.has(row.id) || !id(row.sourceId) || typeof row.sourceSha256 !== 'string' ||
        !/^[a-f0-9]{64}$/.test(row.sourceSha256) || !text(row.locator) ||
        !fields(row.definition, definitionFields) || !definitionFields.every(field => text(row.definition[field])) ||
        !['increase', 'decrease', 'no-change', 'unclear'].includes(row.reportedDirection) || !text(row.reportedResult)) {
      fail(`Invalid or duplicate evidence row at /evidence/${index}.`);
    }
    const anchor = JSON.stringify([row.sourceSha256, row.locator]);
    if (anchors.has(anchor)) fail(`Duplicate source revision and locator at /evidence/${index}.`);
    anchors.add(anchor);
    byId.set(row.id, { inputPointer: `/evidence/${index}`, ...row });
  }

  const proposal = input.proposal;
  const used = new Set();
  const resolve = ids => {
    if (!list(ids)) fail('Expected a nonempty evidenceIds list.');
    return ids.map(reference => {
      if (!id(reference) || !byId.has(reference)) fail('Proposal refers to an unknown evidence ID.');
      if (used.has(reference)) fail('Proposal repeats an evidence ID.');
      used.add(reference);
      return byId.get(reference);
    });
  };
  const requireCoverage = () => {
    if (used.size !== byId.size) fail('Proposal must account for every evidence row exactly once.');
  };
  const definitions = rows => new Set(rows.map(definitionKey));
  const allEvidence = [...byId.values()];
  const incompatibleOutcomeDefinitions = definitions(allEvidence).size > 1;
  const directions = new Set(allEvidence.map(row => row.reportedDirection));
  let disposition;

  switch (proposal?.mode) {
    case 'pooled': {
      if (!fields(proposal, ['mode', 'evidenceIds', 'estimate']) || !Number.isFinite(proposal.estimate)) fail('Invalid pooled proposal.');
      resolve(proposal.evidenceIds);
      requireCoverage();
      if (incompatibleOutcomeDefinitions) fail('Shared pooled estimate rejected: incompatible outcome definitions.');
      fail('Shared pooled estimate not checked: matching definitions alone do not establish pooling eligibility.');
      break;
    }
    case 'stratified': {
      if (!fields(proposal, ['mode', 'strata']) || !list(proposal.strata)) fail('Invalid stratified proposal.');
      const names = new Set();
      const strata = proposal.strata.map(stratum => {
        if (!fields(stratum, ['id', 'evidenceIds']) || !id(stratum.id) || names.has(stratum.id)) fail('Invalid or duplicate stratum ID.');
        names.add(stratum.id);
        const evidence = resolve(stratum.evidenceIds);
        if (definitions(evidence).size > 1) fail(`Stratum ${stratum.id} mixes incompatible outcome definitions.`);
        return { id: stratum.id, evidence };
      });
      requireCoverage();
      disposition = { mode: 'stratified', strata };
      break;
    }
    case 'narrative-only': {
      if (!fields(proposal, ['mode', 'reason', 'evidenceIds']) || !text(proposal.reason)) fail('Expected an explicit narrative-only reason.');
      disposition = { mode: 'narrative-only', reason: proposal.reason, evidence: resolve(proposal.evidenceIds) };
      requireCoverage();
      break;
    }
    default:
      fail('Expected a pooled, stratified or narrative-only proposal.');
  }

  return {
    kind: 'evidence-synthesis-handoff-check', schemaVersion: 1, disposition,
    incompatibleOutcomeDefinitions,
    opposingReportedDirections: directions.has('increase') && directions.has('decrease'),
    limits: 'Checks declared outcome definitions and links to supplied rows only. Does not verify source bytes, interpret results, establish independence or causality, or compute or approve estimates.',
  };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) fail('Pipe the synthesis handoff JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 256 * 1024) fail('Synthesis handoff exceeds 256 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  console.log(JSON.stringify({ ...check(parseInput(bytes)), inputSha256: digest(bytes) }, null, 2));
} catch (error) {
  console.error(error.code ? 'Could not read synthesis handoff.' : error.message);
  process.exitCode = 1;
}
