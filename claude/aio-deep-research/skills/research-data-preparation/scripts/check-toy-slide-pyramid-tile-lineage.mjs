import { jsonDigest as digest, sha256 } from './fixture-digests.mjs';

const integer = (n, low, high) => Number.isSafeInteger(n) && n >= low && n <= high;
const key = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/u.test(value);
const splits = new Set(['train', 'test']);

function index(rows, label) {
  if (!Array.isArray(rows) || rows.length > 128) throw new Error(`Invalid ${label} list`);
  const result = new Map();
  for (const row of rows) {
    if (!key(row?.id) || result.has(row.id)) throw new Error(`Invalid or duplicate ${label} ID`);
    result.set(row.id, row);
  }
  return result;
}

function slideCatalog(pyramids) {
  const slides = index(pyramids, 'slide');
  const assigned = new Map();
  for (const slide of slides.values()) {
    const { subject, split, width0, height0, pixelNm0, levels } = slide;
    if (!key(subject) || !splits.has(split) || !integer(width0, 1, 64) ||
        !integer(height0, 1, 64) || !integer(pixelNm0, 1, 10000) ||
        !Array.isArray(levels) || !levels.length || levels.length > 7 || levels[0]?.downsample !== 1) {
      throw new Error('Invalid synthetic pyramid');
    }
    if (assigned.has(subject) && assigned.get(subject) !== split) throw new Error('Conflicting subject assignments');
    assigned.set(subject, split);
    for (const level of levels) {
      const { downsample, mask } = level ?? {};
      if (!integer(downsample, 1, 64) || width0 % downsample || height0 % downsample ||
          !Array.isArray(mask) || mask.length !== height0 / downsample ||
          mask.some(row => typeof row !== 'string' || row.length !== width0 / downsample || /[^TA.]/u.test(row))) {
        throw new Error('Invalid synthetic mask geometry');
      }
    }
  }
  return slides;
}

function inspect(candidate, record, slide) {
  const { id, level, box } = candidate;
  const { downsample, mask } = slide.levels[level];
  const [x, y, w, h] = box;
  const pixelNm = slide.pixelNm0 * downsample;
  const box0 = box.map(value => value * downsample);
  const reasons = [];
  if (record.slide !== slide.id) reasons.push('wrong-slide');
  if (record.level !== level) reasons.push('wrong-level');
  if (record.pixelNm !== pixelNm) reasons.push('wrong-scale');
  if (!splits.has(record.split)) reasons.push('invalid-split');
  if (!integer(record.score, 0, 10000)) reasons.push('invalid-score');
  if (x < 0 || y < 0 || x + w > mask[0].length || y + h > mask.length) {
    reasons.push('out-of-bounds');
  } else {
    const window = mask.slice(y, y + h).map(row => row.slice(x, x + w)).join('');
    if (window.includes('A')) reasons.push('artifact');
    else if (!window.includes('T')) reasons.push('blank');
  }
  return { id, slide: slide.id, subject: slide.subject, level, box, downsample, box0, pixelNm,
    pixelNm0: slide.pixelNm0, assignedSplit: slide.split, proposedSplit: record.split,
    reportedSlide: record.slide, reportedLevel: record.level, reportedPixelNm: record.pixelNm,
    score: record.score, reasons };
}

function conflicts(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[field])) groups.set(row[field], []);
    groups.get(row[field]).push(row);
  }
  return Array.from(groups, ([id, members]) => ({ id,
    splits: [...new Set(members.map(row => row.proposedSplit))].sort(),
    tiles: members.map(row => row.id),
  })).filter(group => group.splits.length > 1);
}

export function auditSyntheticPyramids(bytes) {
  if (typeof bytes !== 'string' || Buffer.byteLength(bytes, 'utf8') > 65536) throw new Error('Invalid synthetic snapshot size');
  const { pyramids, candidates, tiles } = JSON.parse(bytes);
  const slides = slideCatalog(pyramids);
  const plan = index(candidates, 'candidate');
  const provided = index(tiles, 'tile');
  if (provided.size !== plan.size || [...plan.keys()].some(id => !provided.has(id))) {
    throw new Error('Tile IDs do not match candidate plan');
  }
  const rows = Array.from(plan.values(), candidate => {
    const slide = slides.get(candidate.slide);
    const { level, box } = candidate;
    if (!slide || !integer(level, 0, slide.levels.length - 1) || !Array.isArray(box) || box.length !== 4 ||
        !box.every((n, i) => integer(n, i < 2 ? -64 : 1, 64))) throw new Error('Invalid candidate geometry');
    return inspect(candidate, provided.get(candidate.id), slide);
  });
  const eligible = rows.filter(row => !row.reasons.length);
  const leakage = { slides: conflicts(eligible, 'slide'), subjects: conflicts(eligible, 'subject') };
  for (const row of eligible) {
    if (row.proposedSplit !== row.assignedSplit) row.reasons.push('split-mismatch');
  }
  const retained = eligible.filter(row => !row.reasons.length);
  const aggregates = Array.from(slides.keys(), slide => {
    const members = retained.filter(row => row.slide === slide);
    const ids = members.map(row => row.id);
    const sum = members.reduce((total, row) => total + row.score, 0);
    return { slide, ids, count: ids.length, sum, mean: ids.length ? sum / ids.length : null };
  });
  return { snapshotSha256: sha256(bytes), rows, retained, leakage, aggregates };
}

const unique = values => new Set(values).size === values.length;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Reassembly compares caller-supplied toy tiles with an independent reference grid.
export function reassembleGrid(tiles, plan, expected) {
  const { shape: [height, width], channels, scale, selection } = plan;
  const grid = Array.from({ length: height }, () => Array(width));
  if (!unique(selection.map(tile => tile.id)) || !unique(tiles.map(tile => tile.id)) || tiles.length !== selection.length) throw new Error('Tile selection mismatch');
  const byId = new Map(tiles.map(tile => [tile.id, tile]));
  for (const { id, row, column, shape: [h, w] } of selection) {
    const tile = byId.get(id);
    if (tile?.row !== row || tile.column !== column || tile.axis !== 'row-column' || tile.scale !== scale || !equal(tile.channels, channels)) {
      throw new Error('Tile coordinate, axis, channel or scale mismatch');
    }
    if (tile.values.length !== h || tile.values.some(line => line.length !== w)) throw new Error('Tile shape mismatch');
    tile.values.forEach((line, r) => line.forEach((values, c) => {
      if (row + r < 0 || row + r >= height || column + c < 0 || column + c >= width || grid[row + r][column + c] !== undefined ||
          values.length !== channels.length) throw new Error('Tile coverage or channel count mismatch');
      grid[row + r][column + c] = [...values];
    }));
  }
  if (!equal(grid, expected)) throw new Error('Reassembled mask or channel values differ from reference');
  return { grid, gridSha256: digest(grid), planSha256: digest(plan) };
}
