import { id, list } from './bounded-keyed-receipt-guards.mjs';
import { sorted, equal, unique } from './toy-round-trip-comparison-helpers.mjs';

// Undirected archived edges keep their original support labels, regardless of declared root.
export function auditTreeArchive(tree, alignment, archivedRoot) {
  if (!id(tree?.revision) || !id(tree?.inferenceRecord) || !id(alignment?.inputRevision) || !id(alignment?.revision) ||
      tree.alignmentRevision !== alignment.revision || !list(tree.edges) || !tree.edges.length || !list(alignment.tips) ||
      !Array.from(alignment.tips).every(id) || new Set(alignment.tips).size !== alignment.tips.length) return { status: 'unbound-archive' };
  const adjacent = new Map();
  for (const edge of tree.edges) {
    const { a, b, support } = edge ?? {};
    if (!id(a) || !id(b) || a === b || adjacent.get(a)?.has(b) ||
        !(support === null || (typeof support === 'string' && /^[A-Za-z0-9_.%-]{1,32}$/.test(support)))) return { status: 'invalid-tree' };
    if (!adjacent.has(a)) adjacent.set(a, new Set());
    if (!adjacent.has(b)) adjacent.set(b, new Set());
    adjacent.get(a).add(b);
    adjacent.get(b).add(a);
  }
  const seen = new Set(), pending = [tree.root];
  if ((adjacent.get(tree.root)?.size ?? 0) < 2 || (adjacent.get(archivedRoot)?.size ?? 0) < 2) return { status: 'invalid-root' };
  while (pending.length) {
    const node = pending.pop();
    if (seen.has(node)) continue;
    seen.add(node);
    pending.push(...adjacent.get(node));
  }
  if (seen.size !== adjacent.size || tree.edges.length !== adjacent.size - 1) return { status: 'invalid-tree' };
  const tips = [...adjacent].filter(([, neighbors]) => neighbors.size === 1).map(([node]) => node);
  const unmatchedTips = tips.filter(tip => !alignment.tips.includes(tip));
  const missingTips = alignment.tips.filter(tip => !tips.includes(tip));
  const rootingChanged = tree.root !== archivedRoot;
  return { status: unmatchedTips.length || missingTips.length || rootingChanged ? 'flagged' : 'checked',
    treeRevision: tree.revision, inputRevision: alignment.inputRevision, alignmentRevision: alignment.revision,
    inferenceRecord: tree.inferenceRecord, archivedRoot, declaredRoot: tree.root, rootingChanged, unmatchedTips, missingTips,
    branchEvidence: tree.edges.map(edge => ({ ...edge })), directionalInference: 'withheld' };
}

// A small Newick subset: opaque labels, binary/multifurcating groups, no annotations or lengths.
function treeSplits(input) {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('invalid toy tree');
  const tokens = input.match(/[A-Za-z0-9_-]+|[(),;]/g) ?? [];
  if (tokens.join('') !== input.replace(/\s/g, '')) throw new Error('unsupported toy tree syntax');
  let i = 0;
  const groups = [];
  function read(depth) {
    if (depth > 32) throw new Error('toy tree too deep');
    const token = tokens[i++];
    if (token !== '(') {
      if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) throw new Error('missing tip');
      return [token];
    }
    const children = [read(depth + 1)];
    while (tokens[i] === ',') { i++; children.push(read(depth + 1)); }
    if (tokens[i++] !== ')' || children.length < 2) throw new Error('invalid group');
    const tips = children.flat();
    groups.push(tips);
    return tips;
  }
  const tips = sorted(read(0));
  if (tokens[i++] !== ';' || i !== tokens.length || unique(tips).length !== tips.length) throw new Error('invalid toy tree');
  const splits = groups.flatMap(group => {
    const other = tips.filter(tip => !group.includes(tip));
    if (group.length < 2 || other.length < 2) return [];
    return [JSON.stringify(sorted([JSON.stringify(sorted(group)), JSON.stringify(other)]))];
  });
  return { tips, splits: sorted(unique(splits)) };
}

export function treeReceipt(before, after) {
  const a = treeSplits(before), b = treeSplits(after);
  if (!equal(a.tips, b.tips)) return { status: 'tip-set-mismatch' };
  const removed = a.splits.filter(split => !b.splits.includes(split)).length;
  const added = b.splits.filter(split => !a.splits.includes(split)).length;
  return { status: removed || added ? 'topology-changed' : 'topology-equivalent', removed, added };
}
