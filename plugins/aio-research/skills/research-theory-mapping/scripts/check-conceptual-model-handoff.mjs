import { createHash } from 'node:crypto';
import { stdin } from 'node:process';

const maxBytes = 32 * 1024;

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function parseRecord(text) {
  const record = JSON.parse(text);
  // JSON.parse establishes valid syntax first, but discards duplicate keys.
  // Consume each complete string so key-like text inside values is ignored.
  const containers = [];
  for (const [token, quoted, colon] of text.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}\[\]]/gs)) {
    if (colon) {
      const key = JSON.parse(quoted);
      const keys = containers.at(-1);
      requireThat(!keys.has(key), `Duplicate JSON key: ${JSON.stringify(key)}`);
      keys.add(key);
    } else if (token === '{' || token === '[') {
      containers.push(token === '{' ? new Set() : null);
    } else if (token === '}' || token === ']') {
      containers.pop();
    }
  }
  return record;
}

function fields(value, label, names) {
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
  `${label} must contain exactly: ${names.join(', ')}`);
}

function nonblank(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function requireText(value, label, names) {
  for (const name of names) requireThat(nonblank(value[name]), `${label}.${name} must be nonblank text`);
}

const code = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value === value.trim();

function handoff(record, inputSha256) {
  fields(record, 'record', ['kind', 'schemaVersion', 'question', 'observable', 'observation', 'contrastCondition', 'accounts']);
  requireThat(record.kind === 'conceptual-model-comparison' && record.schemaVersion === 1,
    'Expected conceptual-model-comparison version 1');
  requireText(record, 'record', ['question', 'observable', 'contrastCondition']);

  const { question, observable, observation, contrastCondition, accounts } = record;
  const provenance = ['sourceId', 'sourceRevision', 'locator', 'excerpt', 'condition'];
  fields(observation, 'observation', [...provenance, 'sourceKind', 'outcome', 'evidenceLimits']);
  requireText(observation, 'observation', provenance);
  requireThat(observation.sourceKind === 'synthetic', 'Only synthetic observations are supported');
  requireThat(code(observation.outcome), 'observation.outcome must be a lowercase outcome code');
  requireThat(Array.isArray(observation.evidenceLimits) && observation.evidenceLimits.length > 0 &&
    observation.evidenceLimits.every(nonblank), 'Observation requires explicit nonblank evidence limits');
  requireThat(contrastCondition.trim() !== observation.condition.trim(), 'Contrast must use a different condition');

  requireThat(Array.isArray(accounts) && accounts.length === 2, 'Expected exactly two rival accounts');
  for (const account of accounts) {
    fields(account, 'account', ['id', 'mechanism', 'assumption', 'observationPrediction', 'contrastPrediction']);
    requireText(account, 'account', ['mechanism', 'assumption']);
    requireThat(code(account.id), 'account.id must be a lowercase account code');
    requireThat(account.observationPrediction === observation.outcome,
      'Both accounts must predict the observed outcome for this bounded comparison');
    requireThat(code(account.contrastPrediction), 'account.contrastPrediction must be a lowercase outcome code');
  }
  requireThat(accounts[0].id !== accounts[1].id, 'Rival account IDs must be distinct');
  requireThat(accounts[0].contrastPrediction !== accounts[1].contrastPrediction,
    'Proposed contrast must have different predicted outcomes for the two rivals');

  return {
    kind: 'conceptual-model-handoff',
    schemaVersion: 1,
    inputSha256,
    fromPhase: 'R12',
    nextPhase: 'R13',
    question,
    observable,
    observation: { ...observation, classification: 'non-discriminating' },
    accounts: accounts.map(({ id, mechanism, assumption, observationPrediction }) =>
      ({ id, mechanism, assumption, observationPrediction })),
    contrast: {
      condition: contrastCondition,
      status: 'proposed-not-observed',
      predictions: accounts.map(({ id, contrastPrediction }) => ({ accountId: id, outcome: contrastPrediction })),
    },
    theoryStatus: 'not-validated',
  };
}

try {
  const chunks = [];
  let size = 0;
  for await (const chunk of stdin) {
    size += chunk.length;
    requireThat(size <= maxBytes, 'Input exceeds 32 KiB');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const record = parseRecord(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const inputSha256 = createHash('sha256').update(bytes).digest('hex');
  console.log(JSON.stringify(handoff(record, inputSha256), null, 2));
} catch (error) {
  console.error(`Conceptual model handoff rejected: ${error.message}`);
  process.exitCode = 1;
}
