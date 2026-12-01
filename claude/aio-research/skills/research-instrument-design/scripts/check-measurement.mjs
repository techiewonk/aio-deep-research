import { createHash } from 'node:crypto';

const paths = ['base', 'extended'];
const maxItems = 32;
const maxBytes = 64 * 1024;
const isId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);
const hasFields = (value, fields) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
const isCount = value => Number.isSafeInteger(value) && value >= 0;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function decode(bytes) {
  let text, record;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    record = JSON.parse(text);
  } catch {
    throw new Error('Expected valid UTF-8 JSON.');
  }

  // With JSON syntax checked, a string immediately followed by a colon is a
  // member name. Consume whole strings so braces inside prompts are ignored.
  const objects = [];
  for (const [token, string, colon] of text.matchAll(/("(?:[^"\\]|\\.)*")([ \t\r\n]*:)?|[{}]/gs)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (colon) {
      const name = JSON.parse(string);
      const members = objects.at(-1);
      requireThat(!members.has(name), 'Duplicate JSON decision key.');
      members.add(name);
    }
  }
  return record;
}

function check(record, fixtureSha256) {
  requireThat(hasFields(record, ['kind', 'schemaVersion', 'instrument', 'plannedScore', 'cases']) &&
    record.kind === 'synthetic-measurement' && record.schemaVersion === 1,
  'Expected a version 1 synthetic measurement fixture.');
  const { instrument, plannedScore, cases } = record;
  requireThat(hasFields(instrument, ['id', 'revision', 'items']) && isId(instrument.id) && isId(instrument.revision) &&
    Array.isArray(instrument.items) && instrument.items.length <= maxItems, 'Invalid instrument.');
  requireThat(hasFields(plannedScore, ['id', 'rule']) && isId(plannedScore.id) && plannedScore.rule === 'correct-over-applicable',
    'Invalid planned score.');

  const itemIds = new Set();
  for (const item of instrument.items) {
    requireThat(hasFields(item, ['id', 'construct', 'prompt', 'appliesOn', 'answerKey']) && isId(item.id) &&
      isId(item.construct) && typeof item.prompt === 'string' && item.prompt.trim().length > 0 && item.prompt.length <= 300 &&
      ['all', 'extended'].includes(item.appliesOn) && typeof item.answerKey === 'boolean', 'Invalid instrument item.');
    requireThat(!itemIds.has(item.id), 'Duplicate item ID.');
    itemIds.add(item.id);
  }
  requireThat(instrument.items.some(item => item.appliesOn === 'all') &&
    instrument.items.some(item => item.appliesOn === 'extended'), 'Instrument must exercise both paths with different denominators.');
  requireThat(Array.isArray(cases) && cases.length === paths.length, 'Expected one case for each path.');
  const byPath = new Map();
  for (const row of cases) {
    requireThat(hasFields(row, ['path', 'answers', 'recordedScore']) && paths.includes(row.path), 'Invalid path case.');
    requireThat(!byPath.has(row.path), 'Duplicate path case.');
    byPath.set(row.path, row);
  }

  const blockers = [];
  const checks = paths.map(path => {
    const { answers, recordedScore } = byPath.get(path);
    const applicable = instrument.items.filter(item => item.appliesOn === 'all' || item.appliesOn === path);
    const applicableItemIds = applicable.map(item => item.id);
    requireThat(hasFields(answers, applicableItemIds) && applicableItemIds.every(id => typeof answers[id] === 'boolean'),
      `Answers for ${path} must contain exactly one Boolean for each applicable item, and none for skipped items.`);
    requireThat(hasFields(recordedScore, ['numerator', 'denominator']) && isCount(recordedScore.numerator) &&
      isCount(recordedScore.denominator), `Invalid recorded score for ${path}.`);
    const computedScore = {
      numerator: applicable.filter(item => answers[item.id] === item.answerKey).length,
      denominator: applicable.length,
    };
    for (const field of ['numerator', 'denominator']) {
      if (recordedScore[field] !== computedScore[field]) {
        blockers.push({ path, field, recorded: recordedScore[field], computed: computedScore[field] });
      }
    }
    return { path, applicableItemIds, recordedScore, computedScore };
  });
  return {
    kind: 'measurement-check-receipt', schemaVersion: 1,
    fixtureSha256,
    status: blockers.length ? 'blocked' : 'measurement-check-passed',
    checks,
    blockers,
    handoff: blockers.length ? null : {
      reviewPhase: 'R21', instrumentId: instrument.id, instrumentRevision: instrument.revision, plannedScore,
    },
    limits: 'Synthetic routing and score arithmetic only. No psychometric validity, pilot readiness, or approval is established.',
  };
}

try {
  requireThat(process.argv.length === 2 && !process.stdin.isTTY, 'Pipe a local synthetic measurement fixture into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= maxBytes, 'Fixture exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const receipt = check(decode(bytes), createHash('sha256').update(bytes).digest('hex'));
  console.log(JSON.stringify(receipt, null, 2));
  if (receipt.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
