import { createHash } from 'node:crypto';

const kind = 'synthetic-image-series-manifest';
const limit = 64 * 1024;
const token = /^[a-z0-9][a-z0-9-]{0,63}$/;
const licenses = new Set(['toy-license-a', 'toy-license-b']);

function requireCondition(ok, message) {
  if (!ok) throw new Error(message);
}

function shape(value, required, optional = []) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    required.every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}
const isToken = value => typeof value === 'string' && token.test(value);
const list = value => Array.isArray(value) && value.length <= 128;

function parse(text) {
  const value = JSON.parse(text);
  // Syntax is already checked. Quoted tokens shield structural characters;
  // track property names separately for each object, including escaped aliases.
  const keys = [];
  for (const [part] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"\s*:?|[{}]/g)) {
    if (part === '{') keys.push(new Set());
    else if (part === '}') keys.pop();
    else if (part.endsWith(':')) {
      const key = JSON.parse(part.slice(0, -1));
      const current = keys.at(-1);
      requireCondition(!current.has(key), 'duplicate JSON key');
      current.add(key);
    }
  }
  return value;
}

function check(input, inputSha256) {
  requireCondition(shape(input, ['schemaVersion', 'kind', 'revision', 'approvedImageIds', 'series', 'images', 'annotations']) &&
    input.schemaVersion === 1 && input.kind === kind && isToken(input.revision) &&
    list(input.approvedImageIds) && input.approvedImageIds.every(isToken) &&
    list(input.series) && input.series.length > 0 && list(input.images) && list(input.annotations), 'invalid manifest envelope');
  const scope = new Set(input.approvedImageIds);
  requireCondition(scope.size === input.approvedImageIds.length, 'duplicate scope ID');

  const series = new Map();
  const images = new Map();
  const files = new Map();
  const annotationIds = new Set();
  const issues = [];
  function flag(code, locator, seriesId, relatedLocators = []) {
    issues.push({ code, locator, seriesId, relatedLocators });
    if (series.has(seriesId)) series.get(seriesId).held = true;
  }

  for (const [i, row] of input.series.entries()) {
    requireCondition(shape(row, ['id', 'citation'], ['license']) && isToken(row.id) &&
      isToken(row.citation) && (!Object.hasOwn(row, 'license') || isToken(row.license)), 'invalid series row');
    requireCondition(!series.has(row.id), 'duplicate series ID');
    const locator = `/series/${i}`;
    series.set(row.id, { id: row.id, locator, license: row.license ?? null, citation: row.citation,
      images: [], annotations: [], held: false });
    if (!Object.hasOwn(row, 'license')) flag('missing-license', locator, row.id);
    else if (!licenses.has(row.license)) flag('unknown-license', `${locator}/license`, row.id);
  }

  for (const [i, row] of input.images.entries()) {
    requireCondition(shape(row, ['id', 'seriesId', 'fileId', 'axes']) && isToken(row.id) &&
      series.has(row.seriesId) && isToken(row.fileId) && list(row.axes) && row.axes.length > 0 &&
      row.axes.every(isToken) && new Set(row.axes).size === row.axes.length, 'invalid image row');
    requireCondition(!images.has(row.id), 'duplicate image ID');
    const image = { ...row, locator: `/images/${i}`, scopeIndex: input.approvedImageIds.indexOf(row.id) };
    images.set(row.id, image);
    series.get(row.seriesId).images.push(image);
    if (!files.has(row.fileId)) files.set(row.fileId, []);
    files.get(row.fileId).push(image);
    if (!scope.has(row.id)) flag('out-of-scope-image', `${image.locator}/id`, row.seriesId);
  }
  requireCondition([...scope].every(id => images.has(id)), 'approved image missing from inventory');
  for (const matches of files.values()) {
    if (matches.length < 2) continue;
    for (const image of matches) {
      const witness = image === matches[0] ? matches[1] : matches[0];
      flag('duplicate-file-id', `${image.locator}/fileId`, image.seriesId, [`${witness.locator}/fileId`]);
    }
  }

  for (const [i, row] of input.annotations.entries()) {
    requireCondition(shape(row, ['id', 'seriesId', 'imageId', 'axis']) &&
      Object.values(row).every(isToken), 'invalid annotation row');
    requireCondition(!annotationIds.has(row.id), 'duplicate annotation ID');
    annotationIds.add(row.id);
    const locator = `/annotations/${i}`;
    const image = images.get(row.imageId);
    if (!series.has(row.seriesId)) flag('orphan-annotation', `${locator}/seriesId`, row.seriesId);
    else if (!image) flag('orphan-annotation', `${locator}/imageId`, row.seriesId);
    else if (image.seriesId !== row.seriesId) flag('wrong-image', `${locator}/imageId`, row.seriesId, [image.locator]);
    else if (!image.axes.includes(row.axis)) flag('wrong-axis', `${locator}/axis`, row.seriesId, [`${image.locator}/axes`]);
    else if (!scope.has(image.id)) flag('annotation-out-of-scope', `${locator}/imageId`, row.seriesId, [image.locator]);
    else series.get(row.seriesId).annotations.push({ ...row, locator, imageLocator: image.locator });
  }

  for (const row of series.values()) {
    if (!row.images.length) flag('missing-series-images', row.locator, row.id);
  }
  const records = [...series.values()].map(({ held, images: items, ...row }) => ({
    ...row, status: held ? 'held' : 'eligible-as-recorded', images: items.map(({ scopeIndex, ...image }) => ({
      ...image, scopeLocator: scopeIndex === -1 ? null : `/approvedImageIds/${scopeIndex}`,
    })),
  }));
  return { schemaVersion: 1, kind, inputSha256, revision: input.revision, issues, series: records,
    handoffSeriesIds: records.filter(row => row.status === 'eligible-as-recorded').map(row => row.id) };
}

try {
  const [optIn, pin, ...extra] = process.argv.slice(2);
  requireCondition(optIn === '--synthetic' && /^[0-9a-f]{64}$/.test(pin) && !extra.length,
    'expected --synthetic and a retained lowercase SHA-256');
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    requireCondition(length <= limit, 'manifest exceeds 64 KiB');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const digest = createHash('sha256').update(bytes).digest('hex');
  requireCondition(digest === pin, 'manifest pin mismatch');
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('invalid UTF-8');
  }
  process.stdout.write(`${JSON.stringify(check(parse(text), digest))}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof SyntaxError ? 'invalid JSON' : error.message}\n`);
  process.exitCode = 1;
}
