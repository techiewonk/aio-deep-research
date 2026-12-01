import { createHash } from 'node:crypto';

const byteLimit = 32 * 1024;

function parseRecord(bytes) {
  let text, record;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    record = JSON.parse(text, (key, value, context) => {
      if (['rank', 'days', 'budgetUnits'].includes(key) && typeof value === 'number' &&
          !/^(?:0|[1-9]\d*)$/.test(context.source)) {
        throw new Error('Rank, time and budget require exact nonnegative integer tokens.');
      }
      return value;
    });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) throw new Error('Expected a UTF-8 JSON decision record without a BOM.');
    throw error;
  }
  // JSON.parse checks syntax but permits last-wins keys. In valid JSON,
  // each colon follows a key; strings are tokenized whole before inspection.
  const scopes = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]:]/g)) {
    if (token === '{' || token === '[') scopes.push(new Set());
    else if (token === '}' || token === ']') scopes.pop();
    else if (token === ':') {
      const key = JSON.parse(previous);
      const keys = scopes.at(-1);
      if (keys.has(key)) throw new Error('Duplicate JSON object key.');
      keys.add(key);
    }
    if (scopes.length > 16) throw new Error('JSON nesting exceeds the record limit.');
    previous = token;
  }
  return record;
}

function fields(record, names, where) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      Object.keys(record).length !== names.length || !names.every(name => Object.hasOwn(record, name))) {
    throw new Error(`Missing or unexpected fields in ${where}.`);
  }
}

function label(value, where) {
  if (typeof value !== 'string' || !value.trim() || value.length > 400) {
    throw new Error(`${where} must be nonblank text of at most 400 characters.`);
  }
}

function id(value, where) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/u.test(value) || value !== value.trim()) {
    throw new Error(`${where} must be a lowercase identifier of at most 64 characters.`);
  }
}

function count(value, where) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${where} must be a nonnegative safe integer.`);
}

function list(value, min, max, where) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new Error(`${where} must contain ${min}–${max} entries.`);
  }
  return value;
}

function unique(set, value, where) {
  if (set.has(value)) throw new Error(`Duplicate ${where}.`);
  set.add(value);
}

function skillSet(entries, where) {
  const seen = new Set();
  for (const skill of list(entries, 0, 8, where)) {
    id(skill, where);
    unique(seen, skill, where);
  }
  return seen;
}

function evaluate(record, inputSha256) {
  fields(record, ['kind', 'schemaVersion', 'shortlistRevision', 'decisionOwner', 'criteria', 'limits', 'options'], 'handoff');
  if (record.kind !== 'r03-feasibility-declaration' || record.schemaVersion !== 1) {
    throw new Error('Expected an r03-feasibility-declaration, schema version 1.');
  }
  const { shortlistRevision, decisionOwner, criteria, limits } = record;
  label(shortlistRevision, 'shortlistRevision');
  label(decisionOwner, 'decisionOwner');
  label(criteria, 'criteria');
  fields(limits, ['days', 'budgetUnits', 'availableSkills'], 'limits');
  count(limits.days, 'limits.days');
  count(limits.budgetUnits, 'limits.budgetUnits');
  const availableSkills = skillSet(limits.availableSkills, 'availableSkills');

  const optionIds = new Set();
  const ranks = new Set();
  const options = list(record.options, 1, 5, 'options');
  const rankedOptions = options.map(option => {
    fields(option, ['id', 'revision', 'rank', 'rankRationale', 'days', 'budgetUnits', 'requiredSkills', 'requirements', 'r04Review'], 'option');
    id(option.id, 'option.id');
    unique(optionIds, option.id, 'option identifier');
    if (!Number.isInteger(option.rank) || option.rank < 1 || option.rank > options.length) {
      throw new Error('Ranks must be consecutive integers starting at 1.');
    }
    unique(ranks, option.rank, 'rank');
    label(option.revision, 'option.revision');
    label(option.rankRationale, 'option.rankRationale');
    label(option.r04Review, 'option.r04Review');
    count(option.days, 'option.days');
    count(option.budgetUnits, 'option.budgetUnits');

    const blockers = [];
    const requirementIds = new Set();
    for (const requirement of list(option.requirements, 0, 8, 'requirements')) {
      fields(requirement, ['id', 'access', 'reason', 'declaredEvidence'], 'access requirement');
      id(requirement.id, 'requirement.id');
      unique(requirementIds, requirement.id, 'requirement identifier within an option');
      label(requirement.reason, 'requirement.reason');
      if (!['granted', 'denied', 'unknown'].includes(requirement.access)) throw new Error('Invalid access state.');
      const evidence = requirement.declaredEvidence;
      if (evidence !== null) {
        fields(evidence, ['source', 'revision'], 'declaredEvidence');
        label(evidence.source, 'declaredEvidence.source');
        label(evidence.revision, 'declaredEvidence.revision');
      } else if (requirement.access === 'granted') {
        throw new Error('Declared granted access requires a source and revision reference.');
      }
      if (requirement.access !== 'granted') blockers.push({ kind: 'access', ...requirement });
    }
    if (option.days > limits.days) blockers.push({ kind: 'time', required: option.days, available: limits.days });
    if (option.budgetUnits > limits.budgetUnits) blockers.push({ kind: 'budget', required: option.budgetUnits, available: limits.budgetUnits });
    for (const skill of skillSet(option.requiredSkills, 'requiredSkills')) {
      if (!availableSkills.has(skill)) blockers.push({ kind: 'skill', skill });
    }
    return { ...option, eligibility: blockers.length ? 'blocked' : 'eligible-under-declarations', blockers };
  }).sort((a, b) => a.rank - b.rank);

  const candidate = rankedOptions.find(option => option.eligibility === 'eligible-under-declarations');
  return {
    kind: 'r03-feasibility-handoff', schemaVersion: 1, phase: 'R03',
    inputSha256, shortlistRevision, decisionOwner, criteria, limits, rankedOptions,
    status: !candidate ? 'no-eligible-option' : candidate.rank === 1 ? 'preferred-proposed' : 'fallback-proposed',
    selected: candidate ? { id: candidate.id, revision: candidate.revision, rank: candidate.rank } : null,
    nextReview: candidate
      ? { phase: 'R04', status: 'proposed', check: candidate.r04Review }
      : { phase: 'R04', status: 'held', check: 'Resolve blockers or revise the shortlist in R03 before R04 review.' },
    authorization: 'not-verified-or-granted',
    scientificRelevance: 'not-evaluated',
  };
}

try {
  const [expected] = process.argv.slice(2);
  if (process.argv.length !== 3 || expected.length !== 64 || !/^[a-f0-9]+$/u.test(expected) || process.stdin.isTTY) {
    throw new Error('Usage: pipe the decision record to node check-handoff.mjs EXPECTED_SHA256.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > byteLimit) throw new Error('Decision record exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) throw new Error('Decision record SHA-256 does not match the expected revision.');
  console.log(JSON.stringify(evaluate(parseRecord(bytes), actual), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
