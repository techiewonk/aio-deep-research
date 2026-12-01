import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../skills/research-theory-mapping/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-conceptual-model-handoff.mjs', root));
const fixture = readFileSync(new URL('assets/conceptual-model-example.json', root));
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8', timeout: 5000 });

function rejected(input, message) {
  const result = run(typeof input === 'string' || Buffer.isBuffer(input) ? input : JSON.stringify(input));
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

test('R12 keeps a shared observed outcome non-discriminating and passes both rivals to R13', () => {
  const input = JSON.parse(fixture);
  const result = run(fixture);
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {
    kind: 'conceptual-model-handoff',
    schemaVersion: 1,
    inputSha256: createHash('sha256').update(fixture).digest('hex'),
    fromPhase: 'R12',
    nextPhase: 'R13',
    question: input.question,
    observable: input.observable,
    observation: { ...input.observation, classification: 'non-discriminating' },
    accounts: input.accounts.map(({ contrastPrediction, ...account }) => account),
    contrast: {
      condition: input.contrastCondition,
      status: 'proposed-not-observed',
      predictions: [
        { accountId: 'checklist-guidance', outcome: 'at-least-60s' },
        { accountId: 'practice-fluency', outcome: 'under-60s' },
      ],
    },
    theoryStatus: 'not-validated',
  });
});

test('rejects comparisons outside the two-account shared-observation and competing-prediction case', () => {
  let input = JSON.parse(fixture);
  input.accounts.pop();
  rejected(input, /exactly two rival accounts/);

  input = JSON.parse(fixture);
  input.accounts[1].id = input.accounts[0].id;
  rejected(input, /IDs must be distinct/);

  input = JSON.parse(fixture);
  input.accounts[1].observationPrediction = input.accounts[0].contrastPrediction;
  rejected(input, /both accounts must predict the observed outcome/i);

  input = JSON.parse(fixture);
  input.accounts[1].contrastPrediction = input.accounts[0].contrastPrediction;
  rejected(input, /different predicted outcomes/);
});

test('fails closed without evidence limits or when input supplies its own theory disposition', () => {
  const input = JSON.parse(fixture);
  input.observation.evidenceLimits = [];
  rejected(input, /explicit nonblank evidence limits/);
  input.observation.evidenceLimits = [' '];
  rejected(input, /explicit nonblank evidence limits/);
  input.observation.evidenceLimits = ['Only one synthetic row.'];
  input.theoryStatus = 'validated';
  rejected(input, /record must contain exactly/);
});

test('rejects repeated decision keys at different levels, including escaped aliases', () => {
  const json = fixture.toString();
  rejected(json.replace('"schemaVersion":', '"schemaVersion":2,"schemaVersion":'), /Duplicate JSON key: "schemaVersion"/);
  rejected(json.replace('"contrastPrediction":', '"contrastPrediction":"under-60s","contrast\\u0050rediction":'),
    /Duplicate JSON key: "contrastPrediction"/);
  const input = JSON.parse(fixture);
  input.observation.excerpt += ' | annotations: {"outcome": "under-60s", "outcome": "under-60s"}';
  const result = run(JSON.stringify(input));
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
});

test('rejects input above the local checker size cap', () => {
  rejected(Buffer.alloc(32 * 1024 + 1, 32), /Input exceeds 32 KiB/);
});
