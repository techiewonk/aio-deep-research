import { createHash } from 'node:crypto';

const id = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(v);
const sha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const text = v => typeof v === 'string' && Boolean(v.trim()) && v.length <= 1024;
const key = (source, record) => JSON.stringify([source, record]);
const decisions = ['include', 'exclude', 'pending'];

function reconcile(input) {
  if (input?.kind !== 'search-screening-handoff' || input.schemaVersion !== 1 || !sha(input.protocolSha256) ||
      !Array.isArray(input.exports) || !input.exports.length || input.exports.length > 256 ||
      !Array.isArray(input.links) || input.links.length > 4096 || !Array.isArray(input.reports) || input.reports.length > 4096) {
    throw new Error('Invalid search-to-screening worklist.');
  }
  const exports = new Map();
  const records = new Map();
  for (const row of input.exports) {
    if (!id(row?.id) || exports.has(row.id) || !sha(row.exportSha256) ||
        !['complete', 'partial', 'failed', 'skipped'].includes(row.status) || !Array.isArray(row.recordIds) ||
        row.recordIds.length > 4096 || (!['complete', 'partial'].includes(row.status) && row.recordIds.length)) {
      throw new Error('Invalid or duplicate search export.');
    }
    exports.set(row.id, row.status);
    for (const recordId of row.recordIds) {
      const pair = key(row.id, recordId);
      if (!id(recordId) || records.has(pair) || records.size >= 4096) throw new Error('Invalid, duplicate, or excess search records.');
      records.set(pair, { exportId: row.id, recordId });
    }
  }
  const reports = new Map();
  for (const row of input.reports) {
    if (!id(row?.id) || reports.has(row.id) || !sha(row.revisionSha256) ||
        !decisions.includes(row.titleAbstract) || ![...decisions, 'unavailable', 'not-applicable'].includes(row.fullText) ||
        ((row.titleAbstract === 'include') === (row.fullText === 'not-applicable')) ||
        (row.fullText === 'include' ? !id(row.studyId) : row.studyId !== null) ||
        ((row.titleAbstract === 'exclude' || row.fullText === 'exclude' || row.fullText === 'unavailable') && !text(row.reason))) {
      throw new Error('Invalid or duplicate report, stage order, or study linkage.');
    }
    reports.set(row.id, row);
  }
  const linked = new Set();
  const reportIds = new Set();
  for (const row of input.links) {
    if (!id(row?.exportId) || !id(row.recordId) || !id(row.reportId) || !text(row.basis)) throw new Error('Invalid recorded identity link.');
    const pair = key(row.exportId, row.recordId);
    if (!records.has(pair) || linked.has(pair) || !reports.has(row.reportId)) throw new Error('Unknown or duplicate record-to-report link.');
    linked.add(pair);
    reportIds.add(row.reportId);
  }
  const unlinkedRecords = [...records].filter(([pair]) => !linked.has(pair)).map(([, row]) => row);
  const orphanReports = [...reports.keys()].filter(id => !reportIds.has(id));
  const incompleteExports = [...exports].filter(([, status]) => status !== 'complete').map(([id, status]) => ({ id, status }));
  const stageCounts = { titleAbstract: { include: 0, exclude: 0, pending: 0 },
    fullText: { include: 0, exclude: 0, pending: 0, unavailable: 0, 'not-applicable': 0 } };
  const studies = new Set();
  for (const row of reports.values()) {
    stageCounts.titleAbstract[row.titleAbstract]++;
    stageCounts.fullText[row.fullText]++;
    if (row.studyId !== null) studies.add(row.studyId);
  }
  const ready = !unlinkedRecords.length && !orphanReports.length && !incompleteExports.length &&
    !stageCounts.titleAbstract.pending && !stageCounts.fullText.pending && !stageCounts.fullText.unavailable;
  return { schemaVersion: 1, protocolSha256: input.protocolSha256, status: ready ? 'declared-handoff-reconciled' : 'not-ready',
    counts: { sourceRecords: records.size, linkedRecords: linked.size, distinctLinkedReports: reportIds.size,
      duplicateRecordLinks: linked.size - reportIds.size, ...stageCounts },
    includedStudies: null, provisionalIncludedStudies: studies.size,
    unlinkedRecords, orphanReports, incompleteExports,
    limits: 'Checks declared links only. Does not fetch records, resolve identities, authenticate receipts, or decide eligibility.' };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the search-to-screening worklist JSON into this checker.');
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
  const receipt = reconcile(input);
  console.log(JSON.stringify({ ...receipt, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (receipt.status === 'not-ready') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the search-to-screening worklist.' : error.message);
  process.exitCode = 1;
}
