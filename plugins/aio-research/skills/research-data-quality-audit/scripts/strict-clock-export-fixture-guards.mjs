export const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
export const tick = value => Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000;
export const list = (value, max) => {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) throw new RangeError('Invalid fixture list size');
  return value;
};
export function index(rows, max) {
  const byId = new Map();
  for (const row of list(rows, max)) {
    if (!token(row?.id) || byId.has(row.id)) throw new TypeError('Invalid or duplicate fixture ID');
    byId.set(row.id, row);
  }
  return byId;
}
