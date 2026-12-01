import { isDeepStrictEqual } from 'node:util';
import { sampleMatrixReceipt, sha256 } from './check-workbook-join-climate-and-csv-lock.mjs';
import { toyCrystalAudit } from './check-frozen-data-lineage.mjs';

const token = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const offset = value => Number.isSafeInteger(value) && value >= 0;

// Nonnegative, zero-based integer offsets; the end offset is excluded.
export const boundaryConvention = 'zero-based-half-open';

export function gridReceipt(left, right) {
  const audit = toyCrystalAudit(left, right, 1e-8);
  return {
    equivalent: audit.declaredSymmetryMatches && audit.speciesMatch && audit.positionsMatch && !audit.occupancyIssue,
    compositionChanged: !audit.speciesMatch || audit.sites[0].occupancy !== audit.sites[1].occupancy,
    occupancyIssue: audit.occupancyIssue,
  };
}

export function intervalReceipt({ start, end, rows }, exported) {
  if (!offset(start) || !offset(end) || start >= end || !Array.isArray(rows)) throw new Error('Invalid interval fixture');
  const ids = new Set();
  for (const row of rows) {
    if (!token(row.id) || ids.has(row.id) || !offset(row.offset) || !token(row.tag)) throw new Error('Invalid source row');
    ids.add(row.id);
  }
  const expected = new Map(rows.filter(row => row.offset >= start && row.offset < end).map(row => [row.id, row]));
  const report = { convention: boundaryConvention, matched: [...expected.keys()], observed: [], issues: [] };
  const reread = JSON.parse(exported);
  if (!Array.isArray(reread)) throw new Error('Expected exported rows');
  const seen = new Set();
  for (const row of reread) {
    if (!token(row?.id) || !offset(row.offset) || seen.has(row.id)) throw new Error('Invalid exported row identity');
    seen.add(row.id);
    report.observed.push(row.id);
    const source = expected.get(row.id);
    if (!source) report.issues.push({ kind: 'unexpected-match', id: row.id, offset: row.offset });
    else {
      if (row.offset !== source.offset) report.issues.push({ kind: 'offset-changed', id: row.id });
      if (!Object.hasOwn(row, 'tag')) report.issues.push({ kind: 'tag-lost', id: row.id, tag: source.tag });
      else if (row.tag !== source.tag) report.issues.push({ kind: 'tag-changed', id: row.id });
    }
  }
  for (const id of expected.keys()) if (!seen.has(id)) report.issues.push({ kind: 'missing-match', id });
  return report;
}

export function annotationReceipt({ matrix, annotations, clustering, markers }) {
  const study = { id: 'toy-matrix', revision: 'matrix-v1' };
  const [platform, release] = ['toy-grid', 'grid-v1'];
  if (!matrix.length || matrix.some(({ values }) => !Array.isArray(values) || !values.length ||
      values.length !== matrix[0].values.length || !Array.from(values).every(Number.isFinite))) {
    throw new Error('Expected a rectangular numeric fixture matrix');
  }
  const lineage = sampleMatrixReceipt({
    study, platforms: [{ platform, release }],
    samples: annotations.map(({ id }) => ({ sample: id, platform, release, study: study.id, studyRevision: study.revision })),
    matrix: matrix.map(({ id, values }) => ({ sample: id, platform, release, values })),
  });
  if (lineage.issues.length || !token(clustering) || annotations.some(({ label }) => !token(label)) ||
      markers.some(row => !token(row.feature) || !token(row.clustering))) throw new Error('Invalid annotation lineage');
  const positionMismatches = lineage.linked.flatMap(({ sample, index }) => {
    const row = annotations[index];
    return row.id === sample ? [] : [{ index, expectedId: sample, observedId: row.id, observedLabel: row.label }];
  });
  return {
    matrixSha256: lineage.inputs.matrixSha256,
    positionMismatches,
    markers: markers.map(row => ({ ...row, evidence: row.clustering === clustering ? 'exploratory' : 'unverified' })),
  };
}

// Ordered, tiny JSON tree of fictional labels; no domain-format parsing.
const readTree = bytes => {
  const { revision, root } = JSON.parse(bytes);
  if (!token(revision)) throw new Error('Missing tree revision');
  const leaves = new Set();
  const nodes = [];
  const visit = (node, path) => {
    if (!token(node?.label) || (node.children !== undefined && (!Array.isArray(node.children) || !node.children.length))) {
      throw new Error('Invalid tree node');
    }
    if (node.children === undefined) {
      if (leaves.has(node.label)) throw new Error(`Duplicate leaf label: ${node.label}`);
      leaves.add(node.label);
    }
    const hasLength = Object.hasOwn(node, 'length');
    if (hasLength && (!Number.isFinite(node.length) || node.length < 0)) throw new Error('Invalid branch length');
    nodes.push({ path, label: node.label, children: node.children?.length ?? 0, hasLength, length: node.length });
    node.children?.forEach((child, index) => visit(child, `${path}/${index}`));
  };
  visit(root, 'root');
  return { revision, nodes };
};

export function treeReceipt(input, exported) {
  const before = readTree(input);
  const after = readTree(exported);
  if (!isDeepStrictEqual(before.nodes.map(({ path, label, children }) => [path, label, children]),
    after.nodes.map(({ path, label, children }) => [path, label, children]))) throw new Error('Tree topology or labels changed');
  const issues = before.nodes.flatMap(({ path, label, hasLength, length }, index) => {
    const other = after.nodes[index];
    if (hasLength === other.hasLength && length === other.length) return [];
    return [{ path, label, kind: hasLength && !other.hasLength ? 'length-lost' : 'length-changed' }];
  });
  return {
    input: { revision: before.revision, sha256: sha256(input) },
    exported: { revision: after.revision, sha256: sha256(exported) },
    issues,
  };
}

export function revisionLedger(releases, recognizedAssembly) {
  if (!token(recognizedAssembly)) throw new Error('Expected a fixture assembly pin');
  const byAccession = new Map();
  const seenReleases = new Set();
  const issues = [];
  for (const { revision, records } of releases) {
    if (!token(revision) || seenReleases.has(revision)) throw new Error('Invalid or duplicate release revision');
    seenReleases.add(revision);
    const seen = new Set();
    for (const { accession, submitter, grade, reviewStatus, scoreVersion, assembly } of records) {
      if (![accession, submitter, grade, reviewStatus].every(token)) throw new Error('Invalid ledger row');
      const key = JSON.stringify([accession, submitter]);
      if (seen.has(key)) throw new Error('Duplicate submitter record in release');
      seen.add(key);
      if (!byAccession.has(accession)) byAccession.set(accession, []);
      byAccession.get(accession).push({ revision, submitter, grade, reviewStatus,
        scoreVersion: scoreVersion ?? null, assembly: assembly ?? null });
      const identify = { accession, submitter, revision };
      if (scoreVersion == null) issues.push({ ...identify, kind: 'missing-score-version' });
      else if (!token(scoreVersion)) throw new Error('Invalid score version');
      if (assembly !== recognizedAssembly) issues.push({ ...identify, kind: 'unresolved-assembly', assembly: assembly ?? null });
    }
  }
  return {
    entries: [...byAccession].map(([accession, rows]) => ({
      accession, revisions: rows, disagreement: new Set(rows.map(row => row.grade)).size > 1,
    })),
    issues,
  };
}
