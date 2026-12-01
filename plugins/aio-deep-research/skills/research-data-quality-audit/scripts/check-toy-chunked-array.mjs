import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const count = (shape) => shape.reduce((a, b) => a * b, 1);
const positions = function* (start, stop, prefix = []) {
  if (prefix.length === start.length) { yield prefix; return; }
  for (let i = start[prefix.length]; i < stop[prefix.length]; i++) {
    yield* positions(start, stop, [...prefix, i]);
  }
};
const zero = (shape) => shape.map(() => 0);
const flatIndex = (shape, point) => point.reduce((i, v, axis) => i * shape[axis] + v, 0);
const chunkGrid = ({ shape, chunks }) => shape.map((n, i) => Math.ceil(n / chunks[i]));
const extent = ({ shape, chunks }, key) => chunks.map((n, i) => Math.min(n, shape[i] - key[i] * n));

function checkLayout(layout) {
  const { shape, chunks, axes, units, codec, fill } = layout;
  if (!Array.isArray(shape) || shape.length !== 3 ||
      !shape.every(n => Number.isSafeInteger(n) && n > 0) || count(shape) > 4096 ||
      !Array.isArray(chunks) || chunks.length !== 3 ||
      !chunks.every((n, i) => Number.isSafeInteger(n) && n > 0 && n <= shape[i]) ||
      !Array.isArray(axes) || axes.length !== 3 ||
      !axes.every((a, i) => typeof a?.name === 'string' && a.name.length > 0 &&
        Array.isArray(a.coordinates) && a.coordinates.length === shape[i] &&
        a.coordinates.every(c => typeof c === 'string' || Number.isFinite(c)) &&
        new Set(a.coordinates).size === shape[i]) || new Set(axes.map(a => a.name)).size !== 3 ||
      typeof units !== 'string' || !units || codec !== 'json-number-array' || !Number.isFinite(fill)) {
    throw new Error('invalid layout');
  }
}

export function writeToyArray(layout, values) {
  checkLayout(layout);
  if (!Array.isArray(values) || values.length !== count(layout.shape) ||
      Array.from(values).some(v => !Number.isFinite(v))) throw new Error('invalid values');
  const store = new Map();
  const hashes = new Map();
  for (const key of positions(zero(layout.shape), chunkGrid(layout))) {
    const chunk = [...positions(zero(key), extent(layout, key))].map(offset =>
      values[flatIndex(layout.shape, offset.map((n, i) => n + key[i] * layout.chunks[i]))]);
    const bytes = JSON.stringify(chunk);
    store.set(key.join(','), bytes);
    hashes.set(key.join(','), digest(bytes));
  }
  return { store, manifest: { layout: structuredClone(layout), hashes } };
}

function validateLayout(manifest, observed) {
  checkLayout(manifest.layout);
  checkLayout(observed);
  if (!equal(manifest.layout, observed)) throw new Error('layout mismatch');
}

function readChunk(manifest, read, key) {
  const id = key.join(',');
  const bytes = read(id);
  if (bytes === undefined) throw new Error(`missing chunk ${id}`);
  if (typeof bytes !== 'string' || digest(bytes) !== manifest.hashes.get(id)) {
    throw new Error(`corrupt chunk ${id}`);
  }
  const values = JSON.parse(bytes);
  if (!Array.isArray(values) || values.length !== count(extent(manifest.layout, key)) ||
      values.some(v => !Number.isFinite(v))) throw new Error(`invalid chunk ${id}`);
  return values;
}

export function readToySlice(manifest, observed, read, start, stop) {
  validateLayout(manifest, observed);
  if (!Array.isArray(start) || !Array.isArray(stop) || start.length !== 3 || stop.length !== 3 ||
      !observed.shape.every((n, i) => Number.isSafeInteger(start[i]) && Number.isSafeInteger(stop[i]) &&
        0 <= start[i] && start[i] < stop[i] && stop[i] <= n)) throw new Error('invalid slice');
  const cache = new Map();
  const values = [];
  for (const point of positions(start, stop)) {
    const key = point.map((n, i) => Math.floor(n / observed.chunks[i]));
    const id = key.join(',');
    if (!cache.has(id)) cache.set(id, readChunk(manifest, read, key));
    const offset = point.map((n, i) => n % observed.chunks[i]);
    values.push(cache.get(id)[flatIndex(extent(observed, key), offset)]);
  }
  return {
    values,
    axes: observed.axes.map((a, i) => ({ name: a.name, coordinates: a.coordinates.slice(start[i], stop[i]) })),
    units: observed.units,
  };
}

export function auditToyInventory(manifest, observed, read) {
  validateLayout(manifest, observed);
  return [...positions(zero(observed.shape), chunkGrid(observed))].map(key => {
    const id = key.join(',');
    try {
      const values = readChunk(manifest, read, key);
      return { id, status: values.every(v => v === observed.fill) ? 'all-fill' : 'present' };
    } catch (error) {
      if (error.message === `missing chunk ${id}`) return { id, status: 'missing' };
      if (error.message === `corrupt chunk ${id}` || error.message === `invalid chunk ${id}`) {
        return { id, status: 'invalid' };
      }
      throw error;
    }
  });
}
