// Local conversion of reviewed, parsed JSON; no source discovery or inference.
const fail = message => { throw new Error(message); };
const record = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const shape = (v, required, optional = []) => record(v) && required.every(k => Object.hasOwn(v, k)) &&
  Object.keys(v).every(k => required.includes(k) || optional.includes(k));
const label = v => typeof v === 'string' && v.length > 0 && v.length <= 128 && v === v.trim();
const list = (v, max) => Array.isArray(v) && v.length <= max;
const owns = (v, k) => Object.hasOwn(v, k);

function copyJson(value) {
  let budget = 65536;
  function visit(v, depth) {
    budget -= (typeof v === 'string' ? v.length : 0) + 1;
    if (budget < 0 || depth > 20) fail('JSON size or nesting limit exceeded.');
    if (v === null || ['string', 'boolean'].includes(typeof v) || Number.isFinite(v)) return v;
    if (Array.isArray(v)) return Array.from(v, x => visit(x, depth + 1));
    if (!record(v)) fail('Expected parsed JSON values.');
    return Object.fromEntries(Object.entries(v).map(([k, x]) => {
      budget -= k.length;
      return [k, visit(x, depth + 1)];
    }));
  }
  return visit(value, 0);
}

function aliasIndex(definitions, name) {
  if (!list(definitions, 64) || !definitions.length) fail(`Expected ${name} definitions.`);
  const index = new Map();
  for (const entry of definitions) {
    if (!shape(entry, ['name', 'aliases']) || !label(entry.name) || !list(entry.aliases, 16)) {
      fail(`Invalid ${name} definition.`);
    }
    for (const spelling of [entry.name, ...entry.aliases]) {
      if (!label(spelling) || index.has(spelling)) fail(`Invalid or ambiguous ${name} spelling.`);
      index.set(spelling, entry.name);
    }
  }
  return index;
}

// Encode punctuation and control characters so data cannot add Markdown syntax or links.
const literal = value => String(value).replace(/[\x00-\x1f\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7f]/g,
  c => `&#${c.charCodeAt(0)};`);
const display = value => literal(typeof value === 'string' ? value : JSON.stringify(value));
const link = item => `[${item.id}](#${item.anchor})`;

export function buildEvidenceReport(input) {
  const worklist = copyJson(input);
  if (!shape(worklist, ['schemaVersion', 'schema', 'items']) || worklist.schemaVersion !== 1 ||
      !list(worklist.items, 128) || !worklist.items.length) fail('Expected a version 1 report worklist with 1–128 items.');
  const { schema } = worklist;
  if (!shape(schema, ['categories', 'fields', 'contentsMetrics', 'uncertaintyMarkers', 'hideUncertain']) ||
      !list(schema.contentsMetrics, 8) || !list(schema.uncertaintyMarkers, 16) ||
      !schema.uncertaintyMarkers.every(label) || new Set(schema.uncertaintyMarkers).size !== schema.uncertaintyMarkers.length ||
      typeof schema.hideUncertain !== 'boolean') fail('Invalid report schema.');
  const categories = aliasIndex(schema.categories, 'category');
  const fields = aliasIndex(schema.fields, 'field');
  const metrics = schema.contentsMetrics;
  if (!metrics.every(name => fields.get(name) === name && fields.has(name)) || new Set(metrics).size !== metrics.length) {
    fail('Contents metrics must be distinct canonical field names.');
  }

  const ids = new Set();
  const normalization = [];
  const uncertainty = [];
  const items = worklist.items.map(original => {
    if (!shape(original, ['id', 'category', 'fields']) || typeof original.id !== 'string' ||
        !/^[a-z0-9][a-z0-9-]{0,63}$/.test(original.id) || ids.has(original.id) || !label(original.category) ||
        !list(original.fields, 64)) fail('Invalid item or duplicate item ID.');
    const { id } = original;
    ids.add(id);
    const anchor = `item-${id}`;
    const category = categories.get(original.category) ?? null;
    if (category !== original.category) {
      normalization.push({ id, anchor, type: category === null ? 'unknown-category' : 'category-alias',
        original: original.category, canonical: category });
    }
    const seen = new Set();
    const normalizedFields = original.fields.map(field => {
      if (!shape(field, ['name', 'value'], ['uncertaintyMarker']) || !label(field.name) ||
          (owns(field, 'uncertaintyMarker') && !schema.uncertaintyMarkers.includes(field.uncertaintyMarker))) {
        fail('Invalid field or undeclared uncertainty marker.');
      }
      const canonical = fields.get(field.name) ?? null;
      const key = canonical ?? field.name;
      if (seen.has(key)) fail('Multiple fields resolve to the same name in one item.');
      seen.add(key);
      if (canonical !== field.name) {
        normalization.push({ id, anchor, type: canonical === null ? 'undeclared-field' : 'field-alias',
          original: field.name, canonical });
      }
      const status = owns(field, 'uncertaintyMarker') ? 'uncertain' : 'unmarked';
      const hidden = canonical === null || (status === 'uncertain' && schema.hideUncertain);
      const normalized = { originalName: field.name, canonical, value: field.value, status, hidden };
      if (status === 'uncertain') uncertainty.push({ id, anchor, ...normalized, marker: field.uncertaintyMarker });
      return normalized;
    });
    return { id, anchor, original, category, fields: normalizedFields };
  });

  const render = field => !field || field.hidden ? '—' : `${display(field.value)}${field.status === 'uncertain' ? ' (uncertain)' : ''}`;
  const lines = ['# Evidence report', '', '## Contents', '', `| Item |${metrics.map(name => ` ${literal(name)} |`).join('')}`,
    `| --- |${' --- |'.repeat(metrics.length)}`];
  for (const item of items) {
    lines.push(`| ${link(item)} |${metrics.map(name => ` ${render(item.fields.find(f => f.canonical === name))} |`).join('')}`);
  }
  for (const item of items) {
    lines.push('', `<a id="${item.anchor}"></a>`, `## Item ${item.id}`, '',
      `Category: ${item.category === null ? `Unknown (${literal(item.original.category)})` : literal(item.category)}`, '');
    for (const field of item.fields.filter(f => !f.hidden)) lines.push(`- ${literal(field.canonical)}: ${render(field)}`);
  }
  lines.push('', '## Normalization', '');
  for (const entry of normalization) {
    lines.push(`- ${link(entry)}: ${entry.type}: ${literal(entry.original)}${entry.canonical === null ? '' : ` → ${literal(entry.canonical)}`}`);
  }
  if (!normalization.length) lines.push('None.');
  lines.push('', '## Uncertainty appendix', '');
  for (const entry of uncertainty) {
    lines.push(`- ${link(entry)}: ${literal(entry.canonical ?? entry.originalName)} — uncertain (${literal(entry.marker)}); ${entry.hidden ? 'hidden' : 'shown'}; recorded value: ${display(entry.value)}`);
  }
  if (!uncertainty.length) lines.push('None recorded.');
  return { schemaVersion: 1, items, normalization, uncertainty, markdown: lines.join('\n') + '\n' };
}
