import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const asset = new URL('../../../skills/research-study-design/assets/prospective-experiment-decision-gate.md', import.meta.url);
const chronology = fileURLToPath(new URL('../../../skills/research-preregistration/scripts/check-chronology.mjs', import.meta.url));
// Fixed review pins, never derived from the candidate bytes during the test.
const planPin = 'dcc50fe077639c08292f1bb35ed0aebd63f0e485d4ce23b0331c6d2b44f79600';
const followUpPin = 'a94aa9f9e10b19fdac4dab3a267656b8d2c781e28512436734debc5da94d75ae';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const markdown = readFileSync(asset);
assert.ok(markdown.length <= 16 * 1024, 'toy fixture exceeds 16 KiB');

function block(name) {
  // Latin-1 is a byte-preserving view; do not normalize line endings or reserialize JSON.
  const raw = markdown.toString('latin1');
  const opening = `^\x60\x60\x60${name}$`;
  assert.equal([...raw.matchAll(new RegExp(opening, 'gm'))].length, 1);
  const match = new RegExp(`${opening}\\n([\\s\\S]*?\\n)^\x60\x60\x60$`, 'm').exec(raw);
  assert.ok(match, `missing exact LF-delimited ${name} block`);
  return Buffer.from(match[1], 'latin1');
}

function pinned(bytes, expected) {
  assert.equal(sha(bytes), expected, 'reviewed byte pin mismatch');
  return JSON.parse(decode(bytes));
}

// A reference calculation over the fixed toy counts, not a general analysis tool.
function evaluate(plan, path) {
  assert.equal(plan.estimand.contrast, 'variant-minus-control-risk-difference');
  assert.equal(plan.estimand.denominator, 'all-assigned-per-arm');
  assert.equal(plan.direction, 'increase');
  assert.equal(plan.uncertainty.method, 'unpooled-wald-risk-difference');
  assert.equal(plan.guardrail.contrast, plan.estimand.contrast);
  assert.equal(plan.guardrail.latchBreach, true);
  assert.deepEqual(plan.looks.map(look => look.use), ['guardrail-only', 'guardrail-and-proximal']);
  assert.deepEqual(Object.keys(path), plan.looks.map(look => look.id));

  function counts(look, outcomeId) {
    const pair = path[look.id][outcomeId];
    assert.ok(Array.isArray(pair) && pair.length === 2 && pair.every(n =>
      Number.isInteger(n) && n >= 0 && n <= look.perArm));
    return pair;
  }

  const guardrails = plan.looks.map(look => {
    const [control, variant] = counts(look, plan.guardrail.outcomeId);
    const excess = (variant - control) * 10_000 / look.perArm;
    return { look: look.id, excess, breach: excess >= plan.guardrail.breachAtOrAboveBasisPoints };
  });
  const final = plan.looks.find(look => look.use === 'guardrail-and-proximal');
  const [control, variant] = counts(final, plan.estimand.outcomeId).map(n => n / final.perArm);
  const difference = variant - control;
  const margin = plan.uncertainty.z * Math.sqrt((control * (1 - control) + variant * (1 - variant)) / final.perArm);
  const [lower, upper] = [difference - margin, difference + margin];
  const mde = plan.minimumDetectableEffect;
  const proximal = lower >= mde ? 'win' : upper < mde ? 'no-win' : 'imprecise';
  const decision = guardrails.some(row => row.breach) ? 'hold' :
    proximal === 'imprecise' ? 'defer' : proximal === 'win' ? 'human-review-only' : 'no-win';
  return { guardrails, difference, lower, upper, proximal, decision };
}

test('independent reviewed pins reject changes to any frozen choice or revision', () => {
  const bytes = block('experiment-plan-v1');
  const text = decode(bytes);
  pinned(bytes, planPin);
  for (const [before, after] of [
    ['within one hour', 'within two hours'],
    ['"increase"', '"decrease"'],
    ['0.10', '0.11'],
    ['"unpooled-wald-risk-difference"', '"pooled-wald-risk-difference"'],
    ['"perArm": 50', '"perArm": 60'],
    ['"breachAtOrAboveBasisPoints": 500', '"breachAtOrAboveBasisPoints": 600'],
    ['{\n', '{ \n'], // Same JSON value, different bytes.
  ]) {
    const changed = text.replace(before, after);
    assert.notEqual(changed, text);
    assert.throws(() => pinned(Buffer.from(changed), planPin), /reviewed byte pin mismatch/);
  }
  const followUpBytes = block('experiment-follow-up-v1');
  pinned(followUpBytes, followUpPin);
  assert.throws(() => pinned(followUpBytes, planPin), /reviewed byte pin mismatch/);
  assert.throws(() => pinned(Buffer.concat([followUpBytes, Buffer.from(' ')]), followUpPin), /reviewed byte pin mismatch/);
});

test('hold a proximal win after any guardrail breach, even when the final look clears', () => {
  const plan = pinned(block('experiment-plan-v1'), planPin);
  const { breached } = JSON.parse(decode(block('experiment-outcomes-v1')));
  const result = evaluate(plan, breached);
  assert.deepEqual(result.guardrails, [
    { look: 'interim', excess: 800, breach: true },
    { look: 'final', excess: 200, breach: false },
  ]);
  assert.deepEqual([result.difference, result.lower, result.upper].map(x => x.toFixed(3)), ['0.350', '0.222', '0.478']);
  assert.equal(result.proximal, 'win');
  assert.equal(result.decision, 'hold');

  // Same winning efficacy with a below-limit interim excess, then an exact final breach.
  const clean = structuredClone(breached);
  clean.interim['repeat-help'] = [3, 5];
  assert.equal(evaluate(plan, clean).decision, 'human-review-only');
  clean.final['repeat-help'] = [10, 15];
  assert.equal(evaluate(plan, clean).decision, 'hold');
});

test('defer when both guardrail looks clear but precision cannot resolve the MDE', () => {
  const plan = pinned(block('experiment-plan-v1'), planPin);
  const { cleanImprecise } = JSON.parse(decode(block('experiment-outcomes-v1')));
  const result = evaluate(plan, cleanImprecise);
  assert.deepEqual(result.guardrails.map(row => row.breach), [false, false]);
  assert.deepEqual([result.difference, result.lower, result.upper].map(x => x.toFixed(3)), ['0.140', '0.003', '0.277']);
  assert.equal(result.proximal, 'imprecise');
  assert.equal(result.decision, 'defer');
});

test('a separately pinned, changed post-access variant is exploratory only', () => {
  const plan = pinned(block('experiment-plan-v1'), planPin);
  const followUp = pinned(block('experiment-follow-up-v1'), followUpPin);
  const { outcomeAccessAt } = JSON.parse(decode(block('experiment-outcomes-v1')));
  assert.equal(followUp.basedOn, plan.id);
  assert.equal(followUp.supersedesNothing, true);
  assert.notEqual(followUp.id, plan.id);
  assert.notEqual(followUp.variant, plan.arms.variant);
  const measure = outcome => ({ id: outcome.outcomeId, measure: outcome.measure });
  const record = {
    kind: 'preregistration-chronology', schemaVersion: 1, frozenOriginalSha256: planPin,
    original: {
      protocolSha256: planPin, recordedAt: plan.recordedAt,
      outcomes: [measure(plan.estimand), measure(plan.guardrail)],
    },
    amendment: {
      protocolSha256: followUpPin, recordedAt: followUp.recordedAt, reason: followUp.reason,
      outcomes: [followUp.proximalOutcome, measure(plan.guardrail)],
    },
    outcomeAccessAt,
  };
  const result = spawnSync(process.execPath, [chronology], {
    input: JSON.stringify(record), encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024,
  });
  assert.equal(result.status, 0, result.stderr || String(result.error));
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.frozenOriginalSha256, planPin);
  assert.equal(receipt.amendmentSha256, followUpPin);
  assert.equal(receipt.amendmentTiming, 'post-access');
  assert.deepEqual(receipt.decisions, [
    { id: 'solve', change: 'modified', timing: 'post-access', disposition: 'exploratory-only' },
    { id: 'repeat-help', change: 'unchanged', timing: 'pre-access', disposition: 'confirmatory-candidate' },
  ]);
  // The unchanged measure retains its original chronology, not a status for the new arm.
  assert.ok(!receipt.confirmatoryCandidates.includes(followUp.proximalOutcome.id));
});
