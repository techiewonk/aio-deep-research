import { createHash } from 'node:crypto';

const sha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const id = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(s);
const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const outcomes = ['no-notice-recorded', 'retraction', 'correction', 'expression-of-concern', 'failed', 'ambiguous'];
const notices = new Set(outcomes.slice(1, 4));

function check(input) {
  if (input?.kind !== 'editorial-notice-worklist' || input.schemaVersion !== 1 || !sha(input.bibliographySha256) ||
      !date(input.notBefore) || !date(input.asOf) || input.notBefore > input.asOf || !Array.isArray(input.requiredSources) ||
      !input.requiredSources.length || input.requiredSources.length > 32 || !input.requiredSources.every(id) ||
      new Set(input.requiredSources).size !== input.requiredSources.length || !Array.isArray(input.references) ||
      !input.references.length || input.references.length > 2048) throw new Error('Invalid editorial notice worklist.');
  const ids = new Set();
  const references = input.references.map(ref => {
    if (!id(ref?.id) || ids.has(ref.id) || !sha(ref.revisionSha256) || !Array.isArray(ref.checks) ||
        ref.checks.length > input.requiredSources.length) throw new Error('Invalid or duplicate reference.');
    ids.add(ref.id);
    const bySource = new Map();
    for (const row of ref.checks) {
      if (!input.requiredSources.includes(row?.source) || bySource.has(row.source) || !date(row.checkedOn) ||
          !outcomes.includes(row.result) || !(row.matchedRevisionSha256 === null || sha(row.matchedRevisionSha256)) ||
          !(row.evidenceSha256 === null || sha(row.evidenceSha256))) throw new Error('Invalid or duplicate editorial lookup.');
      bySource.set(row.source, row);
    }
    const checks = input.requiredSources.map(source => {
      const row = bySource.get(source);
      let status = 'missing';
      if (row) {
        if (['failed', 'ambiguous'].includes(row.result)) status = row.result;
        else if (row.matchedRevisionSha256 !== ref.revisionSha256) status = 'revision-unverified';
        else if (!row.evidenceSha256) status = 'evidence-not-recorded';
        else if (row.checkedOn < input.notBefore || row.checkedOn > input.asOf) status = 'outside-review-window';
        else status = row.result;
      }
      return { source, status, declaredResult: row?.result ?? null };
    });
    return { id: ref.id, status: checks.some(row => notices.has(row.status)) ? 'notice-needs-review' :
      checks.every(row => row.status === 'no-notice-recorded') ? 'no-notice-in-recorded-checks' : 'unresolved', checks };
  });
  return { schemaVersion: 1, bibliographySha256: input.bibliographySha256,
    status: references.every(row => row.status === 'no-notice-in-recorded-checks') ? 'recorded-checks-clear' : 'review-required', references,
    limits: 'Checks declared sources, dates and revision bindings only. No provider lookup, verified exhaustiveness, or editorial judgment.' };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the editorial notice worklist JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Worklist exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  let input;
  try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new Error('Worklist must be valid UTF-8 JSON.'); }
  const report = check(input);
  console.log(JSON.stringify({ ...report, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (report.status !== 'recorded-checks-clear') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the editorial notice worklist.' : error.message);
  process.exitCode = 1;
}
