import { createHash } from 'node:crypto';

const sha = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
const label = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/iu.test(value);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
function requireThat(condition, reason) {
  if (!condition) throw new Error(reason);
}
const revisioned = record => object(record) && label(record.revision);
const provenance = record => ({ revision: record.revision, sha256: sha(record) });

export { label, object, provenance, requireThat, revisioned, sha };
