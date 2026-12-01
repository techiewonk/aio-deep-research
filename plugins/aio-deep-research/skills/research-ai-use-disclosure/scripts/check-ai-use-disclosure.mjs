// Check an AI-use disclosure record: the usage log, the policy summary, and the draft statement agree.
// Usage: node check-ai-use-disclosure.mjs < record.json
// Exit 0: all checks pass. Exit 2: well-formed record with failed checks. Exit 1: malformed input.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const maxBytes = 64 * 1024;
export const purposes = {
  'language-editing': /language[- ]edit|copy-?edit|proofread|grammar|wording/iu,
  translation: /translat/iu,
  'literature-search': /literature[- ]search|search(ed|ing)? for (papers|literature|studies)/iu,
  summarization: /summari[sz]/iu,
  code: /\bcode\b|coding|script/iu,
  'data-analysis': /data[- ]analys|analy[sz]e (the )?data/iu,
  'figure-generation': /figure|image|illustration/iu,
  'text-generation': /draft(ed|ing)? (text|sections?)|generat(e|ed|ing) text|text generation/iu,
  'idea-generation': /brainstorm|idea/iu,
  'review-assistance': /review assist|assist(ed|ing)? (with )?(the )?review/iu,
};
const fieldNames = ['tool', 'version', 'purpose', 'sections', 'humanReview', 'responsibility'];
const nonblank = value => typeof value === 'string' && value.trim() !== '' && value.length <= 8192;

function fail(message) { throw new Error(message); }
function exactKeys(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} must be an object.`);
  const extra = Object.keys(value).filter(key => !keys.includes(key));
  const missing = keys.filter(key => !Object.hasOwn(value, key));
  if (extra.length || missing.length) fail(`${label} has missing or unexpected fields.`);
}
function stringList(value, label, allowEmpty = false) {
  if (!Array.isArray(value) || (!allowEmpty && !value.length) || !value.every(nonblank)) fail(`${label} must be a list of non-empty strings.`);
  return value;
}

// Validate structure, then return the list of failed checks (empty when the record passes).
export function checkDisclosure(record) {
  exactKeys(record, ['schemaVersion', 'kind', 'output', 'policy', 'usageLog', 'statement'], 'Record');
  if (record.schemaVersion !== 1 || record.kind !== 'ai-use-disclosure') fail('Unsupported disclosure record.');
  exactKeys(record.output, ['id', 'revision'], 'Output');
  if (!nonblank(record.output.id) || !nonblank(record.output.revision)) fail('Output needs an id and revision.');
  const { policy, usageLog, statement } = record;
  exactKeys(policy, ['source', 'readOn', 'requiresDisclosure', 'location', 'requiredFields', 'prohibitedPurposes'], 'Policy');
  if (!nonblank(policy.source) || !/^\d{4}-\d{2}-\d{2}$/u.test(policy.readOn ?? '')) fail('Policy needs a source and a readOn date.');
  if (typeof policy.requiresDisclosure !== 'boolean') fail('Policy requiresDisclosure must be true or false.');
  stringList(policy.location, 'Policy location', !policy.requiresDisclosure);
  for (const field of stringList(policy.requiredFields, 'Policy requiredFields', true)) {
    if (!fieldNames.includes(field)) fail(`Unknown required field: ${field}.`);
  }
  for (const purpose of stringList(policy.prohibitedPurposes, 'Policy prohibitedPurposes', true)) {
    if (!Object.hasOwn(purposes, purpose)) fail(`Unknown purpose: ${purpose}.`);
  }
  if (!Array.isArray(usageLog)) fail('Usage log must be a list.');
  const ids = new Set();
  for (const [index, row] of usageLog.entries()) {
    const label = `Usage log row ${index + 1}`;
    exactKeys(row, ['id', 'tool', 'version', 'date', 'purpose', 'affects', 'generatedContent', 'humanReview'], label);
    if (!nonblank(row.id) || ids.has(row.id)) fail(`${label} needs a unique id.`);
    ids.add(row.id);
    if (!nonblank(row.tool) || !nonblank(row.version) || !/^\d{4}-\d{2}-\d{2}$/u.test(row.date ?? '')) fail(`${label} needs tool, version, and date.`);
    if (!Object.hasOwn(purposes, row.purpose)) fail(`${label} has an unknown purpose.`);
    stringList(row.affects, `${label} affects`);
    if (typeof row.generatedContent !== 'boolean') fail(`${label} generatedContent must be true or false.`);
    if (row.humanReview !== null && !nonblank(row.humanReview)) fail(`${label} humanReview must be text or null.`);
  }
  exactKeys(statement, ['location', 'text', 'fields'], 'Statement');
  stringList(statement.location, 'Statement location', true);
  stringList(statement.fields, 'Statement fields', true);
  if (typeof statement.text !== 'string') fail('Statement text must be a string.');

  const failures = [];
  const text = statement.text;
  if (policy.requiresDisclosure && usageLog.length && !nonblank(text)) failures.push({ check: 'statement-present', detail: 'The policy requires a statement and the log records AI use.' });
  for (const row of usageLog) {
    if (policy.prohibitedPurposes.includes(row.purpose)) failures.push({ check: 'prohibited-use', detail: `${row.id}: ${row.purpose} is prohibited by the policy.` });
    if (row.generatedContent && !nonblank(row.humanReview)) failures.push({ check: 'human-review', detail: `${row.id}: generated content has no recorded human review.` });
    if (nonblank(text)) {
      if (!text.includes(row.tool)) failures.push({ check: 'tool-named', detail: `${row.id}: ${row.tool} is not named in the statement.` });
      else if (!text.includes(row.version)) failures.push({ check: 'version-named', detail: `${row.id}: version ${row.version} is not in the statement.` });
      if (!purposes[row.purpose].test(text)) failures.push({ check: 'purpose-described', detail: `${row.id}: the statement does not describe ${row.purpose}.` });
    }
  }
  for (const field of policy.requiredFields) {
    if (!statement.fields.includes(field)) failures.push({ check: 'required-field', detail: `The statement does not declare the required field ${field}.` });
  }
  for (const place of policy.location) {
    if (!statement.location.includes(place)) failures.push({ check: 'location', detail: `The statement is not placed in ${place}.` });
  }
  if (policy.requiredFields.includes('responsibility') && nonblank(text) && !/responsib/iu.test(text)) {
    failures.push({ check: 'responsibility', detail: 'The statement does not state the authors\' responsibility.' });
  }
  return failures;
}

async function readStdin() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > maxBytes) fail('Record exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, length));
  try { return JSON.parse(text); } catch { fail('Expected a JSON record.'); }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const record = await readStdin();
    const failures = checkDisclosure(record);
    console.log(JSON.stringify({
      kind: 'ai-use-disclosure-receipt', output: record.output, status: failures.length ? 'fail' : 'pass',
      toolsLogged: record.usageLog.length, failures,
      note: 'Checks the record against itself; it does not read the policy source or verify that reviews happened.',
    }, null, 2));
    process.exitCode = failures.length ? 2 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
