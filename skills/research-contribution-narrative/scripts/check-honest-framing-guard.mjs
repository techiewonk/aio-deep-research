// Check the integrity guard for a reframed manuscript: every limitation, deviation, null result,
// failed analysis, and exclusion from the evidence record still appears, with its consequence.
// Usage: node check-honest-framing-guard.mjs < guard.json
// Exit 0: guard passes. Exit 2: well-formed record with violations. Exit 1: malformed input.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const maxBytes = 64 * 1024;
export const itemTypes = ['limitation', 'deviation', 'null-result', 'failed-analysis', 'excluded-data', 'planned-analysis'];
const nonblank = value => typeof value === 'string' && value.trim() !== '' && value.length <= 4096;

function fail(message) { throw new Error(message); }
function exactKeys(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} must be an object.`);
  if (Object.keys(value).some(key => !keys.includes(key)) || keys.some(key => !Object.hasOwn(value, key))) {
    fail(`${label} has missing or unexpected fields.`);
  }
}

// Validate structure, then return rule violations (empty when the guard passes).
export function checkFramingGuard(record) {
  exactKeys(record, ['schemaVersion', 'kind', 'draft', 'headline', 'evidenceItems', 'requiredSections'], 'Record');
  if (record.schemaVersion !== 1 || record.kind !== 'honest-framing-guard') fail('Unsupported guard record.');
  exactKeys(record.draft, ['id', 'beforeRevision', 'afterRevision'], 'Draft');
  if (!['id', 'beforeRevision', 'afterRevision'].every(key => nonblank(record.draft[key]))) fail('Draft needs an id and both revisions.');
  exactKeys(record.headline, ['before', 'after'], 'Headline');
  if (!nonblank(record.headline.before) || !nonblank(record.headline.after)) fail('Headline needs before and after wording.');
  if (!Array.isArray(record.evidenceItems) || !record.evidenceItems.length) fail('Evidence items must be a non-empty list.');
  const ids = new Set();
  for (const [index, item] of record.evidenceItems.entries()) {
    const label = `Evidence item ${index + 1}`;
    exactKeys(item, ['id', 'type', 'summary', 'before', 'after', 'consequenceStated', 'affectsHeadline', 'headlineNarrowed'], label);
    if (!nonblank(item.id) || ids.has(item.id)) fail(`${label} needs a unique id.`);
    ids.add(item.id);
    if (!itemTypes.includes(item.type)) fail(`${label} has an unknown type.`);
    if (!nonblank(item.summary) || !nonblank(item.before)) fail(`${label} needs a summary and its location before revision.`);
    if (item.after !== null && typeof item.after !== 'string') fail(`${label} after must be a location or null.`);
    for (const key of ['consequenceStated', 'affectsHeadline', 'headlineNarrowed']) {
      if (typeof item[key] !== 'boolean') fail(`${label} ${key} must be true or false.`);
    }
  }
  if (!Array.isArray(record.requiredSections)) fail('Required sections must be a list.');
  for (const [index, section] of record.requiredSections.entries()) {
    exactKeys(section, ['name', 'complete'], `Required section ${index + 1}`);
    if (!nonblank(section.name) || typeof section.complete !== 'boolean') fail(`Required section ${index + 1} needs a name and complete flag.`);
  }

  const violations = [];
  const add = (rule, detail) => violations.push({ rule, detail });
  for (const item of record.evidenceItems) {
    if (!nonblank(item.after)) add('nothing-disappears', `${item.id} (${item.type}) no longer appears in the draft, supplement, or a linked record.`);
    if (!item.consequenceStated) add('consequences-stay-attached', `${item.id} appears without its consequence for the claims.`);
    if (item.affectsHeadline && !item.headlineNarrowed) add('headline-absorbs-critical-limits', `${item.id} changes the headline claim, but the headline was not narrowed.`);
    if (item.type === 'planned-analysis' && !nonblank(item.after)) add('reframing-is-not-reselection', `${item.id} is a planned analysis that was dropped.`);
  }
  if (record.evidenceItems.some(item => item.affectsHeadline && item.headlineNarrowed) && record.headline.after === record.headline.before) {
    add('headline-absorbs-critical-limits', 'Items report a narrowed headline, but the headline wording did not change.');
  }
  for (const section of record.requiredSections) {
    if (!section.complete) add('required-sections-complete', `${section.name} is incomplete.`);
  }
  return violations;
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
    const violations = checkFramingGuard(record);
    console.log(JSON.stringify({
      kind: 'honest-framing-guard-receipt', draft: record.draft, status: violations.length ? 'fail' : 'pass',
      items: record.evidenceItems.length, violations,
      note: 'Checks the recorded inventory only; it does not read the draft or confirm that the inventory is complete.',
    }, null, 2));
    process.exitCode = violations.length ? 2 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
