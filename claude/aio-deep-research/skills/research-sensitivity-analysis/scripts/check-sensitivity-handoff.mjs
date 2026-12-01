import { createHash } from 'node:crypto';

const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 512 && Boolean(value.trim());
const decimal = value => typeof value === 'string' && value.length <= 64 && /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(value);
const shape = (value, fields) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
const ref = value => shape(value, ['id', 'sha256']) && id(value.id) && sha(value.sha256);
const sameRef = (a, b) => a.id === b.id && a.sha256 === b.sha256;
const contextFields = ['metricId', 'metricRevision', 'unit', 'datasetSha256', 'evaluationSha256'];
const context = value => shape(value, contextFields) && id(value.metricId) && sha(value.metricRevision) &&
  id(value.unit) && sha(value.datasetSha256) && sha(value.evaluationSha256);

function parse(bytes) {
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const record = JSON.parse(source);
  // Valid JSON is already established. Consume strings whole, testing only object member tokens.
  const scopes = [];
  for (const [, name, member, punctuation] of source.matchAll(/("(?:[^"\\]|\\.)*")([\t\r\n ]*:)?|([{}])/gs)) {
    if (punctuation === '{') scopes.push(new Set());
    else if (punctuation === '}') scopes.pop();
    else if (member) {
      const key = JSON.parse(name);
      const keys = scopes.at(-1);
      if (keys.has(key)) throw new Error('Duplicate JSON object key.');
      keys.add(key);
    }
  }
  return record;
}

function direction(estimate) {
  // Exact sign of a decimal string, including signed zero, without float conversion.
  return !/[1-9]/.test(estimate) ? 'zero' : estimate.startsWith('-') ? 'negative' : 'positive';
}

function check(input, inputSha256) {
  if (!shape(input, ['kind', 'schemaVersion', 'declaration', 'claim', 'primary', 'exploratory']) ||
      input.kind !== 'sensitivity-handoff' || input.schemaVersion !== 1) {
    throw new Error('Expected a version 1 sensitivity handoff.');
  }
  const { declaration, claim, primary, exploratory } = input;
  if (!shape(declaration, ['ref', 'primarySpecification', 'context']) || !ref(declaration.ref) ||
      !id(declaration.primarySpecification) || !context(declaration.context) ||
      !shape(claim, ['ref', 'declaration', 'primaryResult']) || !ref(claim.ref) ||
      !ref(claim.declaration) || !ref(claim.primaryResult)) {
    throw new Error('Invalid declaration or linked claim.');
  }
  const resultFields = ['ref', 'declaration', 'specification', 'context', 'estimate'];
  const validResult = (row, fields) => shape(row, fields) && ref(row.ref) && ref(row.declaration) &&
    id(row.specification) && context(row.context) && decimal(row.estimate);
  if (!validResult(primary, resultFields) || !validResult(exploratory, [...resultFields, 'deviation']) ||
      !shape(exploratory.deviation, ['assumption', 'reason']) || !text(exploratory.deviation.assumption) || !text(exploratory.deviation.reason) ||
      exploratory.specification === primary.specification || exploratory.ref.id === primary.ref.id ||
      exploratory.ref.sha256 === primary.ref.sha256) {
    throw new Error('Expected distinct recorded results and one explained exploratory deviation.');
  }

  const receipt = {
    kind: 'sensitivity-handoff-receipt', schemaVersion: 1, inputSha256,
    declaration, linkedClaim: claim,
    primary: { ...primary, role: 'predeclared-primary' },
    exploratory: { ...exploratory, role: 'exploratory-alternative' },
    evidence: 'supplied-records-only', permission: 'not-assessed',
    limits: 'No analysis was run. Declarations, timing and source digests were not independently verified. No permission, specification choice, or claim validity is inferred.',
  };
  const reasons = [];
  if (!sameRef(claim.declaration, declaration.ref)) reasons.push('claim-declaration-mismatch');
  if (!sameRef(claim.primaryResult, primary.ref)) reasons.push('claim-primary-result-mismatch');
  if (primary.specification !== declaration.primarySpecification) reasons.push('primary-specification-mismatch');
  for (const [role, row] of [['primary', primary], ['exploratory', exploratory]]) {
    if (!sameRef(row.declaration, declaration.ref)) reasons.push(`${role}-declaration-mismatch`);
    for (const key of contextFields) {
      if (row.context[key] !== declaration.context[key]) reasons.push(`${role}-${key}-mismatch`);
    }
  }
  if (reasons.length) return { ...receipt, status: 'incomparable', reasons, reopen: [] };

  const directions = { primary: direction(primary.estimate), exploratory: direction(exploratory.estimate) };
  const changed = directions.primary !== directions.exploratory;
  return { ...receipt, status: changed ? 'direction-changed' : 'direction-unchanged', directions,
    reopen: changed ? [claim.ref] : [] };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe one sensitivity handoff JSON record on stdin.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error('Sensitivity handoff exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const receipt = check(parse(bytes), createHash('sha256').update(bytes).digest('hex'));
  console.log(JSON.stringify(receipt, null, 2));
  if (receipt.status !== 'direction-unchanged') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
