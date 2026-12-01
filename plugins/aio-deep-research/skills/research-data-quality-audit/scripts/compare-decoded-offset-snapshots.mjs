import { isDeepStrictEqual } from 'node:util';

const MAX_ROWS = 32;
const MAX_WIDTH = 256;

// Compare small JSON metadata snapshots, not alignment records or archive files.
function indexSnapshot(snapshot) {
  const { width, rows } = snapshot ?? {};
  if (!Number.isSafeInteger(width) || width < 1 || width > MAX_WIDTH ||
      !Array.isArray(rows) || rows.length < 1 || rows.length > MAX_ROWS) return null;

  const byId = new Map();
  for (const row of rows) {
    const { id, offsets } = row ?? {};
    if (typeof id !== 'string' || !/^card-[a-z0-9]{1,12}$/u.test(id) || byId.has(id) ||
        !Array.isArray(offsets) || offsets.length > width) return null;
    let previous = -1;
    for (const offset of offsets) {
      if (!Number.isSafeInteger(offset) || offset <= previous || offset >= width) return null;
      previous = offset;
    }
    byId.set(id, offsets);
  }
  return { width, byId };
}

export function compareOffsetSnapshots(expected, candidate) {
  const left = indexSnapshot(expected);
  if (!left) return { status: 'invalid', side: 'expected' };
  const right = indexSnapshot(candidate);
  if (!right) return { status: 'invalid', side: 'candidate' };
  if (left.width !== right.width) return { status: 'invalid', reason: 'incompatible-widths' };

  let missing = 0;
  let added = 0;
  let shifted = 0;
  for (const [id, offsets] of left.byId) {
    if (!right.byId.has(id)) missing++;
    else if (!isDeepStrictEqual(offsets, right.byId.get(id))) shifted++;
  }
  for (const id of right.byId.keys()) {
    if (!left.byId.has(id)) added++;
  }
  return {
    status: missing || added || shifted ? 'failed' : 'matched',
    expectedRows: left.byId.size, candidateRows: right.byId.size,
    missing, added, shifted,
  };
}
