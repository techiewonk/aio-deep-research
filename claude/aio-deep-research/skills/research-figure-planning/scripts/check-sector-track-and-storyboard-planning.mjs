import { createHash } from 'node:crypto';

const need = (ok, message) => { if (!ok) throw new Error(message); };

// Mirror parsePinnedRecord in skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs
// without requiring that skill in a starter install. Round-tripping rejects duplicate keys and noncompact JSON.
function read({ bytes, sha256 }) {
  need(Buffer.isBuffer(bytes) && bytes.length <= 16 * 1024, 'Expected at most 16 KiB of bytes.');
  need(typeof sha256 === 'string' && /^[a-f0-9]{64}$/.test(sha256) &&
    createHash('sha256').update(bytes).digest('hex') === sha256, 'Record pin mismatch.');
  let value;
  try {
    const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    value = JSON.parse(source);
    need(JSON.stringify(value) === source, 'Expected compact JSON without duplicate keys.');
  } catch {
    throw new Error('Expected compact UTF-8 JSON without duplicate keys.');
  }
  return value;
}

const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const integer = Number.isSafeInteger;
function index(rows, size) {
  need(Array.isArray(rows) && rows.length === size, `Expected ${size} records.`);
  const map = new Map();
  for (const row of rows) {
    need(id(row?.id) && !map.has(row.id), 'Invalid or duplicate record ID.');
    map.set(row.id, row);
  }
  return map;
}

// All ranges are zero-based and half-open; no modulo conversion is permitted.
export function checkSectorTracks(pin) {
  const plan = read(pin);
  need(plan?.basis === 'zero-based-half-open', 'Unsupported sector coordinate basis.');
  const sectors = index(plan.sectors, 3);
  const tracks = index(plan.tracks, 2);
  for (const sector of sectors.values()) need(integer(sector.length) && sector.length > 0, 'Invalid sector length.');
  const intervals = [...tracks.values()].map(track => {
    const rows = index(track.intervals, sectors.size);
    for (const [sector, { start, end }] of rows) {
      const extent = sectors.get(sector)?.length;
      need(extent !== undefined && integer(start) && integer(end) && 0 <= start && start < end && end <= extent,
        `Interval outside sector ${sector} on ${track.id}.`);
    }
    return rows;
  });
  const aligned = [...sectors.keys()].map(sector => {
    const { start, end } = intervals[0].get(sector);
    const other = intervals[1].get(sector);
    need(start === other.start && end === other.end, `Track coordinates differ in ${sector}.`);
    return { sector, start, end, tracks: [...tracks.keys()] };
  });
  return { planSha256: pin.sha256, basis: plan.basis, aligned };
}

// Exact fixture statements are not semantic entailment. Digests bind the referenced local bytes.
export function checkStoryboard({ planPin, sourcePins }) {
  const plan = read(planPin);
  need(Array.isArray(sourcePins) && sourcePins.length >= 1 && sourcePins.length <= 3, 'Expected one to three source pins.');
  const sources = new Map(sourcePins.map(pin => [pin.sha256, read(pin)]));
  need(sources.size === sourcePins.length && plan && sources.has(plan.primarySha256), 'Invalid primary source or duplicate pin.');
  const primary = sources.get(plan.primarySha256);
  for (const source of sources.values()) {
    const excerpts = source?.excerpts;
    need(excerpts && typeof excerpts === 'object' && !Array.isArray(excerpts) &&
      Object.keys(excerpts).length > 0 && Object.entries(excerpts).every(([key, value]) => id(key) && text(value)),
    'Invalid source excerpts.');
  }
  const supported = item => {
    const excerpts = sources.get(item?.sourceSha256)?.excerpts;
    return Boolean(text(item?.text) && id(item?.excerpt) && excerpts && Object.hasOwn(excerpts, item.excerpt) &&
      excerpts[item.excerpt] === item.text);
  };
  const scenes = [...index(plan.scenes, 3).values()];
  if (Object.hasOwn(primary, 'order')) {
    need(Array.isArray(primary.order) && primary.order.length === 3 && new Set(primary.order).size === 3 &&
      primary.order.every(id), 'Invalid pinned order.');
  }
  if (Object.hasOwn(primary, 'motion')) {
    need(integer(primary.motion?.x0) && integer(primary.motion?.v), 'Invalid pinned motion.');
  }
  const caveatRule = primary.requiredCaveat;
  if (Object.hasOwn(primary, 'requiredCaveat')) {
    need(id(caveatRule?.before) && id(caveatRule.excerpt) && Object.hasOwn(primary.excerpts, caveatRule.excerpt) &&
      scenes.some(scene => scene.id === caveatRule.before), 'Invalid pinned caveat rule.');
  }
  const issues = [];
  const flag = (scene, code) => issues.push({ scene, code });
  let previousEnd = 0;
  let caveatSeen = false;
  const timeline = scenes.map((scene, i) => {
    const { id: sceneId, from, to, caption } = scene;
    need(integer(from) && integer(to) && from >= previousEnd && to > from, 'Invalid scene timeline.');
    previousEnd = to;
    if (!supported(scene.narration)) flag(sceneId, 'unsupported-narration');
    if (!text(caption?.text) || !integer(caption.from) || !integer(caption.to) ||
        caption.from < from || caption.to <= caption.from || caption.to > to) flag(sceneId, 'caption-outside-scene');
    if (primary.order && sceneId !== primary.order[i]) flag(sceneId, 'source-order-mismatch');
    if (primary.order && ![scene.narration, scene.frame?.statement].some(item =>
      item?.sourceSha256 === plan.primarySha256 && item.excerpt === sceneId && supported(item))) {
      flag(sceneId, 'missing-linked-step');
    }
    if (caveatRule && sceneId === caveatRule.before && !caveatSeen) flag(sceneId, 'missing-prior-caveat');
    if (caveatRule && [scene.narration, scene.frame?.caveat].some(item =>
      item?.sourceSha256 === plan.primarySha256 && item.excerpt === caveatRule.excerpt && supported(item))) {
      caveatSeen = true;
    }
    const row = { scene: sceneId, from, to, narration: scene.narration, caption, frame: scene.frame };
    if (!primary.motion) return row;
    const { x0, v } = primary.motion;
    const { t, position } = scene.frame ?? {};
    const displacement = v * t;
    const expectedPosition = x0 + displacement;
    if (!integer(t) || t !== from || !integer(displacement) || !integer(expectedPosition) || position !== expectedPosition) {
      flag(sceneId, 'motion-position-mismatch');
    }
    if (caption?.t !== t || caption?.position !== expectedPosition ||
        caption?.text !== `At ${t} s: ${expectedPosition} m.`) flag(sceneId, 'motion-subtitle-mismatch');
    return { ...row, t, position, expectedPosition };
  });
  return { planSha256: planPin.sha256, sourceSha256: [...sources.keys()], timing: 'planned-only', timeline, issues };
}
