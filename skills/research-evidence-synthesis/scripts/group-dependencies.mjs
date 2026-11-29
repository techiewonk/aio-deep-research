import { createHash } from 'node:crypto';

const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function group(input) {
  if (input?.kind !== 'evidence-dependency-worklist' || input.schemaVersion !== 1 || !Array.isArray(input.paths) ||
      !input.paths.length || input.paths.length > 4096) throw new Error('Expected a version 1 evidence dependency worklist.');
  const seen = new Set();
  const owners = new Map();
  const parents = input.paths.map((_, i) => i);
  const root = i => {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  };
  const shared = values => {
    const counts = new Map();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].filter(([, count]) => count > 1).map(([value]) => value);
  };
  for (const [i, row] of input.paths.entries()) {
    if (!id(row?.id) || seen.has(row.id) || !sha(row.sourceSha256) || !['reviewed', 'unresolved'].includes(row.dependencyReview) ||
        !Array.isArray(row.dependencies) || row.dependencies.length > 64 || !row.dependencies.every(id) ||
        new Set(row.dependencies).size !== row.dependencies.length) throw new Error('Invalid or duplicate evidence path or dependency.');
    seen.add(row.id);
    for (const dep of [`source/${row.sourceSha256}`, ...row.dependencies]) {
      if (owners.has(dep)) parents[root(i)] = root(owners.get(dep));
      else owners.set(dep, i);
    }
  }
  const groups = new Map();
  const unresolvedPaths = [];
  for (const [i, row] of input.paths.entries()) {
    const key = root(i);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
    if (row.dependencyReview === 'unresolved') unresolvedPaths.push(row.id);
  }
  return {
    schemaVersion: 1, nominalPaths: input.paths.length, declaredGroups: groups.size, unresolvedPaths,
    groups: [...groups.values()].map(rows => ({ evidencePaths: rows.map(row => ({ id: row.id, sourceSha256: row.sourceSha256 })),
      sharedDependencies: shared(rows.flatMap(row => row.dependencies)),
      sharedSourceRevisions: shared(rows.map(row => row.sourceSha256)),
    })),
    limits: 'Groups only declared overlaps. Separate groups do not establish independence. Not an effective sample size or a pooling decision.',
  };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the evidence dependency worklist JSON into this checker.');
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
  console.log(JSON.stringify({ ...group(input), inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
} catch (error) {
  console.error(error.code ? 'Could not read the evidence dependency worklist.' : error.message);
  process.exitCode = 1;
}
