const kinds = new Map([
  ['patent-application', ['publicationId', 'published-as', 'patent-publication']],
  ['patent-publication', ['grantId', 'granted-as', 'patent-grant']],
  ['patent-grant', null],
  ['trademark', null],
]);
const token = value => typeof value === 'string' && value.length <= 64 &&
  value === value.trim() && /^[a-z0-9][a-z0-9._-]*$/i.test(value);

export function crosswalkHeldLifecycle({ records } = {}) {
  if (!Array.isArray(records) || records.length < 1 || records.length > 128) {
    throw new TypeError('Expected 1–128 held records');
  }
  const ids = new Map();
  const links = [];
  const normalized = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const base = `/records/${index}`;
    if (!record || Object.getPrototypeOf(record) !== Object.prototype ||
        !['id', 'kind', 'number'].every(key => Object.hasOwn(record, key)) ||
        !token(record.id) || !kinds.has(record.kind) || !token(record.number)) {
      throw new TypeError(`Invalid held record at ${base}`);
    }
    const rule = kinds.get(record.kind);
    const allowed = ['id', 'kind', 'number', ...(rule ? [rule[0]] : [])];
    if (Object.keys(record).some(key => !allowed.includes(key))) {
      throw new TypeError(`Unexpected field at ${base}`);
    }
    if (ids.has(record.id)) throw new TypeError(`Duplicate held ID: ${record.id}`);
    ids.set(record.id, record.kind);
    const copy = { id: record.id, kind: record.kind, number: record.number };
    if (rule && Object.hasOwn(record, rule[0])) {
      const [field, type, expected] = rule;
      const to = record[field];
      const locator = `${base}/${field}`;
      if (!token(to)) throw new TypeError(`Invalid evidence at ${locator}`);
      copy[field] = to;
      links.push({ from: record.id, type, to, locator, expected });
    }
    normalized.push(copy);
  }
  return {
    records: normalized,
    links: links.map(({ expected, ...link }) => {
      if (ids.get(link.to) !== expected) throw new TypeError(`Missing or wrong-kind target at ${link.locator}`);
      return link;
    }),
  };
}
