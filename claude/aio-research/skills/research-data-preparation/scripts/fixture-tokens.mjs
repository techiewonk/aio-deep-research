export const token = /^[A-Za-z0-9_-]{1,64}$/;

export function group(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    const key = row[field];
    if (typeof key !== 'string' || !token.test(key)) throw new Error(`Invalid ${field} key`);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

export function unique(rows, field) {
  const groups = group(rows, field);
  if ([...groups.values()].some(matches => matches.length > 1)) throw new Error(`Duplicate ${field} key`);
  return new Map([...groups].map(([key, [row]]) => [key, row]));
}
