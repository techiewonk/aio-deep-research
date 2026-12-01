export const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
export const count = value => Number.isSafeInteger(value) && value >= 0;
export const list = (value, max = 64) => Array.isArray(value) && value.length <= max;
export const keys = rows => list(rows) && Array.from(rows).every(r => id(r?.id)) && new Set(rows.map(r => r.id)).size === rows.length;
