import { createHash } from 'node:crypto';

const maxBytes = 64 * 1024;
const maxRows = 16;
const text = value => typeof value === 'string' && value.trim().length > 0;
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
const rows = value => Array.isArray(value) && value.length > 0 && value.length <= maxRows;
const locates = (line, passages) => Number.isSafeInteger(line) && line >= 1 && line <= passages.length;
const fields = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const require = (condition, message) => { if (!condition) throw new Error(message); };
const status = ['unresolved', 'qualified', 'answered'];

function replay(bytes, twoGrounds) {
  const packet = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
  require(fields(packet, ['revision', 'draft', 'artifacts', 'grounds', 'replies', 'rounds']), 'invalid packet');
  const { revision, draft, artifacts, grounds, replies, rounds } = packet;
  require(id(revision) && rows(draft) && draft.every(text) && rows(artifacts) && artifacts.every(text),
    'revision, draft and artifact passages are required');
  require(rows(grounds) && (!twoGrounds || grounds.length >= 2) && Array.isArray(replies) &&
    replies.length <= maxRows && rows(rounds), 'invalid ground, reply or round count');

  const groundsById = new Map();
  for (const ground of grounds) {
    require(fields(ground, ['id', 'draftLine', 'objection', 'comparison', 'need']) && id(ground.id) &&
      !groundsById.has(ground.id) && locates(ground.draftLine, draft) && text(ground.objection) &&
      id(ground.comparison) && text(ground.need), 'invalid or duplicate ground');
    groundsById.set(ground.id, ground);
  }
  const repliesById = new Map();
  const replyLocators = new Set();
  for (const reply of replies) {
    require(fields(reply, ['id', 'ground', 'revision', 'comparison', 'line', 'strength', 'basis']) &&
      id(reply.id) && !repliesById.has(reply.id) && groundsById.has(reply.ground) && id(reply.revision) &&
      id(reply.comparison) && locates(reply.line, artifacts) && ['limited', 'decisive'].includes(reply.strength) &&
      text(reply.basis), 'invalid or duplicate reply');
    const locator = `${reply.ground}:${reply.line}`;
    require(!replyLocators.has(locator), 'same ground and artifact locator used by more than one reply');
    replyLocators.add(locator);
    repliesById.set(reply.id, reply);
  }

  const selection = twoGrounds ? grounds.slice(0, 2) : grounds;
  const trace = [];
  const ranks = new Map(selection.map(ground => [ground.id, 0]));
  const seen = new Set();
  for (const [index, considered] of rounds.entries()) {
    require(Array.isArray(considered) && considered.length <= maxRows &&
      considered.every(key => repliesById.has(key)) && new Set(considered).size === considered.length,
    'round contains an unknown or duplicate reply');
    const records = [];
    const updates = [];
    const before = new Map(ranks);
    const drivers = new Map();
    for (const key of considered) {
      const { ground, revision: replyRevision, comparison, line, strength, basis } = repliesById.get(key);
      if (!ranks.has(ground)) continue;
      const exclusions = [];
      if (replyRevision !== revision) exclusions.push('wrong-revision');
      if (comparison !== groundsById.get(ground).comparison) exclusions.push('wrong-comparison');
      const repeated = seen.has(key);
      seen.add(key);
      records.push({ reply: key, ground, revision: replyRevision, comparison, line, quote: artifacts[line - 1],
        strength, basis, repeated, exclusions });
      if (repeated || exclusions.length) continue;
      const next = strength === 'decisive' ? 2 : 1;
      if (next > ranks.get(ground)) {
        drivers.set(ground, key);
        ranks.set(ground, next);
      }
    }
    for (const [ground, reply] of drivers) {
      updates.push({ ground, before: status[before.get(ground)], after: status[ranks.get(ground)], reply });
    }
    const dispositions = selection.map(({ id, draftLine, objection, need }) => ({ id, draftLine,
      quote: draft[draftLine - 1], objection, status: status[ranks.get(id)],
      remainingComparison: ranks.get(id) === 2 ? null : need }));
    const open = dispositions.some(ground => ground.remainingComparison !== null);
    trace.push({ round: index + 1, records, updates, basis: updates.length ? 'new eligible evidence changed a ground' :
      records.length && records.every(record => record.repeated) ? 'same replies; no new evidence' :
        'no new evidence changed a ground',
    grounds: dispositions, verdict: open ? 'conditional' : 'answered' });
  }
  return { revision, sha256: createHash('sha256').update(bytes).digest('hex'), trace,
    stopCondition: 'Require decisive same-revision evidence on every ground, or document an evidence/access limit and retain open grounds.' };
}

try {
  const args = process.argv.slice(2);
  require(!args.length || (args.length === 1 && args[0] === '--two-grounds'), 'only --two-grounds is supported');
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    require(size <= maxBytes, 'input exceeds 64 KiB');
    chunks.push(chunk);
  }
  const receipt = replay(Buffer.concat(chunks, size), args.length === 1);
  process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`Invalid objection trace: ${error.message}\n`);
  process.exitCode = 1;
}
