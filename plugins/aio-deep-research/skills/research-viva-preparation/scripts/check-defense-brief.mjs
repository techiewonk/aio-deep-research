import { createHash } from 'node:crypto';

const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const seconds = value => Number.isSafeInteger(value) && value > 0 && value <= 86400;

function parse(text) {
  const data = JSON.parse(text, (key, value, context) => {
    if (['speechSeconds', 'budgetSeconds'].includes(key) && typeof value === 'number' && !/^[1-9]\d*$/.test(context.source)) {
      throw new Error('Timing requires exact positive integer seconds.');
    }
    return value;
  });
  const objects = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') objects.push(new Set());
    else if (token === '[') objects.push(null);
    else if (token === '}' || token === ']') objects.pop();
    else if (token === ':') {
      const name = JSON.parse(previous);
      const keys = objects.at(-1);
      if (keys.has(name)) throw new Error('Duplicate JSON object key.');
      keys.add(name);
    }
    previous = token;
  }
  return data;
}

function check(input) {
  if (input?.kind !== 'defense-brief-worklist' || input.schemaVersion !== 1 || !sha(input.thesisSha256) || !sha(input.deckSha256) ||
      !seconds(input.budgetSeconds) || !Array.isArray(input.claims) || input.claims.length > 256 ||
      !Array.isArray(input.slides) || !input.slides.length || input.slides.length > 128) throw new Error('Invalid defense brief worklist.');
  const claims = new Map();
  for (const row of input.claims) {
    if (!id(row?.id) || claims.has(row.id) || !sha(row.thesisSha256) || !sha(row.evidenceSha256) ||
        !['verified', 'unresolved'].includes(row.status)) throw new Error('Invalid claim record.');
    claims.set(row.id, row);
  }
  const findings = [];
  const slideIds = new Set();
  let totalSeconds = 0;
  for (const slide of input.slides) {
    if (!id(slide?.id) || slideIds.has(slide.id) || !seconds(slide.speechSeconds) || !sha(slide.notesSha256) ||
        !['evidence', 'orientation'].includes(slide.kind) || !Array.isArray(slide.references) || slide.references.length > 32) {
      throw new Error('Invalid or duplicate slide.');
    }
    slideIds.add(slide.id);
    totalSeconds += slide.speechSeconds;
    const record = code => findings.push({ slideId: slide.id, code });
    if (slide.kind === 'evidence' && !slide.references.length) record('evidence-link-missing');
    const used = new Set();
    for (const ref of slide.references) {
      if (!id(ref?.claimId) || !sha(ref.evidenceSha256) || used.has(ref.claimId)) throw new Error('Invalid or duplicate slide evidence link.');
      used.add(ref.claimId);
      const claim = claims.get(ref.claimId);
      if (!claim || claim.thesisSha256 !== input.thesisSha256 || claim.evidenceSha256 !== ref.evidenceSha256 || claim.status !== 'verified') {
        record('claim-not-current');
      }
    }
    if (slide.visual !== null) {
      if (!sha(slide.visual?.exportSha256)) throw new Error('Invalid visual export digest.');
      const review = slide.visual.review;
      if (review?.status !== 'checked' || review.exportSha256 !== slide.visual.exportSha256 || review.deckSha256 !== input.deckSha256) {
        record('visual-review-not-current');
      }
    }
  }
  if (totalSeconds > input.budgetSeconds) findings.push({ code: 'time-budget-exceeded' });
  return { schemaVersion: 1, status: findings.length ? 'not-ready' : 'declared-brief-reconciled', thesisSha256: input.thesisSha256,
    deckSha256: input.deckSha256, budgetSeconds: input.budgetSeconds, totalSeconds, findings,
    limits: 'Checks declared notes, timings, evidence links and visual reviews; does not read or generate slides, inspect note contents, or verify presentation quality.' };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the defense brief worklist into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Worklist exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const input = parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const report = check(input);
  console.log(JSON.stringify({ ...report, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (report.findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the defense brief worklist.' : error.message);
  process.exitCode = 1;
}
