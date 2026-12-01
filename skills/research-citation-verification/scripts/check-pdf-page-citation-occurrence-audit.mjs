import { createHash } from 'node:crypto';
import { citationWorklist, createCitationReceipt, checkCitationReceipt } from './check-citation-occurrence-receipts-and-source-chains.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = new TextDecoder('utf-8', { fatal: true });

// Consume a caller-held, complete physical-page capture, not a PDF supplied to a subprocess.
function prepare({ pdf, pageCount, pageOutputs }, bibliography) {
  if (!Buffer.isBuffer(pdf) || !Number.isSafeInteger(pageCount) || pageCount < 1 ||
      !Array.isArray(pageOutputs) || pageOutputs.length !== pageCount) {
    throw new Error('Expected a PDF snapshot and an output slot for every physical page.');
  }
  const physicalLines = [];
  const lines = [];
  const pages = [];
  for (const [i, stdout] of pageOutputs.entries()) {
    const page = i + 1;
    if (!Buffer.isBuffer(stdout)) throw new Error(`Missing byte capture for physical page ${page}.`);
    const text = decode.decode(stdout).replace(/\r\n/g, '\n').trimEnd();
    const status = text ? 'native-text' : 'no-text-extracted';
    pages.push({ page, status, stdoutSha256: sha(stdout) });
    if (!text) continue;
    for (const [j, line] of text.split('\n').entries()) {
      lines.push(line);
      physicalLines.push({ page, pageLine: j + 1 });
    }
  }
  const draft = Buffer.from(lines.join('\n'), 'utf8');
  const worklist = citationWorklist(draft, bibliography);
  for (const row of worklist.occurrences) {
    if (row.kind !== 'key') worklist.structural.push({ id: row.id, code: 'unsupported-marker' });
  }
  const heldIds = new Set(worklist.occurrences.filter(row => row.kind === 'key').map(row => row.id));
  for (const row of worklist.structural) if (row.code === 'unheld-reference') heldIds.delete(row.id);
  const byId = new Map(worklist.occurrences.map(row => [row.id, row]));
  const pin = row => ({ ...row, ...physicalLines[(row.line ?? byId.get(row.id)?.line) - 1] });
  const pdfSha256 = sha(pdf);
  const pageCoverageComplete = pages.every(row => row.status === 'native-text');
  return { draft, worklist, heldIds, pin, pdfSha256, pages, pageCoverageComplete };
}

export function pdfCitationWorklist(snapshot, bibliography) {
  const { worklist, heldIds, pin, pdfSha256, pages, pageCoverageComplete } = prepare(snapshot, bibliography);
  return { pdfSha256, bibliographySha256: worklist.bibliographySha256, pages, pageCoverageComplete,
    occurrences: worklist.occurrences.map(row => ({ ...pin(row), reconciled: heldIds.has(row.id) })),
    structural: worklist.structural.map(pin) };
}

export function createPdfCitationReceipt(snapshot, bibliography, sources, verdicts) {
  const { draft, heldIds, pdfSha256, pages } = prepare(snapshot, bibliography);
  if (verdicts.some(row => !heldIds.has(row.id))) throw new Error('Only reconciled citation keys can receive a verdict.');
  return { pdfSha256, pages, receipt: createCitationReceipt(draft, bibliography, sources, verdicts) };
}

export function checkPdfCitationReceipt(snapshot, bibliography, sources, recorded) {
  const { draft, worklist, heldIds, pin, pdfSha256, pages, pageCoverageComplete } = prepare(snapshot, bibliography);
  const structural = worklist.structural.map(pin);
  const staleInputs = [];
  if (recorded?.pdfSha256 !== pdfSha256) staleInputs.push('pdf');
  if (recorded?.receipt?.bibliographySha256 !== worklist.bibliographySha256) staleInputs.push('bibliography');
  // A changed PDF is already stale even if every extracted byte is unchanged.
  if (!staleInputs.length && (!Array.isArray(recorded?.pages) || recorded.pages.length !== pages.length ||
      pages.some(({ page, status, stdoutSha256 }, i) => recorded.pages[i]?.page !== page ||
        recorded.pages[i]?.status !== status || recorded.pages[i]?.stdoutSha256 !== stdoutSha256))) {
    staleInputs.push('page-capture');
  }
  let semantic = [];
  let missing = [];
  if (!staleInputs.length) {
    const replay = checkCitationReceipt(draft, bibliography, sources, recorded.receipt);
    staleInputs.push(...replay.staleInputs);
    if (replay.semantic.some(row => !heldIds.has(row.id))) staleInputs.push('receipt');
    if (!staleInputs.length) {
      semantic = replay.semantic.map(pin);
      missing = replay.missing.filter(id => heldIds.has(id));
    }
  }
  const coverageComplete = pageCoverageComplete && !structural.length && !missing.length && !staleInputs.length;
  const submissionReviewBlocked = !coverageComplete || semantic.some(row =>
    row.outcome === 'no-supporting-passage' || row.outcome === 'inaccessible');
  return { pdfSha256, bibliographySha256: worklist.bibliographySha256, pages, structural, semantic, missing,
    staleInputs, pageCoverageComplete, coverageComplete, submissionReviewBlocked };
}
