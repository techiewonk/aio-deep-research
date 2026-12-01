// Bounded local review records. No check is dispatched and no authority is inferred.
import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const distinct = values => new Set(values).size === values.length;
const same = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
const requireThat = (ok, description) => { if (!ok) throw new TypeError(description); };

export function effectiveness(plan, correction, observations) {
  const { actionId, sourceFinding, causeEvidence, correctiveAction, trialIds, expected } = plan;
  requireThat([actionId, sourceFinding, causeEvidence, correctiveAction].every(text)
    && Array.isArray(trialIds) && trialIds.length === 3 && trialIds.every(text) && distinct(trialIds)
    && Number.isSafeInteger(expected), 'expected a linked corrective action and three fixed trials');
  const planSha256 = digest(JSON.stringify([actionId, sourceFinding, causeEvidence, correctiveAction, trialIds, expected]));
  const valid = row => row.actionId === actionId && row.planSha256 === planSha256
    && pin(row.evidenceSha256) && Number.isSafeInteger(row.actual);
  requireThat(correction.id === 'immediate' && !trialIds.includes(correction.id) && valid(correction)
    && observations.every(row => trialIds.includes(row.id) && valid(row))
    && distinct(observations.map(row => row.id)), 'observation not bound to the prespecified plan');
  const trials = trialIds.map(id => {
    const row = observations.find(entry => entry.id === id);
    return row ? { ...row, status: row.actual === expected ? 'clean' : 'recurrence' } : { id, status: 'not-observed' };
  });
  const immediate = correction.actual === expected ? 'pass' : 'fail';
  const status = immediate === 'fail' || trials.some(row => row.status === 'recurrence') ? 'unresolved'
    : trials.some(row => row.status === 'not-observed') ? 'open' : 'clean-under-plan';
  return { planSha256, correction: { ...correction, status: immediate }, trials, status };
}

export function readiness({ artifact, score, threshold, provenance, expectedSourceSha256 }) {
  requireThat([score, threshold].every(value => Number.isFinite(value) && value >= 0 && value <= 100)
    && pin(expectedSourceSha256), 'invalid rubric or source pin');
  const artifactSha256 = digest(artifact);
  const quality = score >= threshold ? 'pass' : 'fail';
  const evidence = provenance?.artifactSha256 === artifactSha256 && provenance?.sourceSha256 === expectedSourceSha256
    ? 'pass' : 'blocked';
  return { artifactSha256, quality, evidence,
    gatedReadiness: quality === 'pass' && evidence === 'pass' ? 'local-gates-met' : 'blocked',
    reason: evidence === 'pass' ? null : provenance == null ? 'missing-provenance' : 'provenance-pin-mismatch' };
}

export function challengeFinding(orderedIds, { id, low, high, consequence, counterargument }, observation) {
  requireThat(orderedIds.every(text) && distinct(orderedIds) && Number.isInteger(low) && Number.isInteger(high)
    && low >= 1 && low <= high && high <= orderedIds.length && [id, consequence, counterargument].every(text),
  'invalid inclusive selection or challenge definition');
  const expected = orderedIds.slice(low - 1, high);
  const fixtureSha256 = digest(JSON.stringify(orderedIds));
  const base = { id, low, high, fixtureSha256, expected, consequence, counterargument };
  if (observation == null) return { ...base, status: 'unperformed', actual: null };
  requireThat(observation.id === id && observation.low === low && observation.high === high
    && observation.fixtureSha256 === fixtureSha256 && observation.actual.every(text), 'unbound finding observation');
  const actual = [...observation.actual];
  return { ...base, actual, status: same(expected, actual) ? 'disproved' : 'confirmed' };
}

const docPath = 'word/document.xml';
const relPath = 'word/_rels/document.xml.rels';
const zipLimit = 64 * 1024;
const memberName = /^[A-Za-z0-9_./\[\]-]{1,128}$/;
const safeMember = name => memberName.test(name) && name.split('/').every(p => p && p !== '.' && p !== '..');

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}

// Only the canonical stored ZIP envelope used by the first-party fixture.
export function fixtureZip(parts) {
  const locals = [], directory = [];
  let offset = 0;
  const entries = Object.entries(parts);
  requireThat(entries.length > 0 && entries.length <= 16, 'invalid fixture ZIP member count');
  for (const [key, xml] of entries) {
    requireThat(safeMember(key) && typeof xml === 'string' && Buffer.byteLength(xml) < zipLimit, 'invalid fixture ZIP member');
    const name = Buffer.from(key), payload = Buffer.from(xml), crc = crc32(payload);
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(33, 12); // DOS date: 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(payload.length, 22);
    local.writeUInt16LE(name.length, 26);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, payload);
    directory.push(central, name);
    offset += 30 + name.length + payload.length;
  }
  const cd = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  requireThat(offset + cd.length + end.length <= zipLimit, 'fixture ZIP exceeds limit');
  return Buffer.concat([...locals, cd, end]);
}

export function fixtureParts(zip) {
  requireThat(Buffer.isBuffer(zip) && zip.length <= zipLimit, 'expected bounded stored fixture ZIP');
  const parts = Object.create(null);
  for (let offset = 0; offset + 30 <= zip.length && zip.readUInt32LE(offset) === 0x04034b50;) {
    const start = offset + 30 + zip.readUInt16LE(offset + 26);
    const end = start + zip.readUInt32LE(offset + 18);
    const name = zip.toString('ascii', offset + 30, start);
    requireThat(end <= zip.length && safeMember(name) && !Object.hasOwn(parts, name)
      && Object.keys(parts).length < 16, 'invalid fixture ZIP member');
    parts[name] = zip.toString('utf8', start, end);
    offset = end;
  }
  requireThat(fixtureZip(parts).equals(zip), 'non-canonical fixture ZIP (headers, directory or CRC)');
  return parts;
}

function inspectFixture(parts) {
  const xml = parts[docPath] ?? '', rels = parts[relPath] ?? '', comments = parts['word/comments.xml'] ?? '';
  const groups = (source, re) => [...source.matchAll(re)].map(match => match.slice(1));
  const ids = re => groups(xml, re).flat();
  return {
    tracked: groups(xml, /<w:(ins|del) w:id="(\d+)"/g),
    headingLevels: ids(/<w:outlineLvl w:val="(\d+)"\/>/g),
    comments: {
      start: ids(/<w:commentRangeStart w:id="(\d+)"\/>/g), end: ids(/<w:commentRangeEnd w:id="(\d+)"\/>/g),
      ref: ids(/<w:commentReference w:id="(\d+)"\/>/g), entries: groups(comments, /<w:comment w:id="(\d+)"/g).flat(),
    },
    charts: ids(/<c:chart r:id="(rId\d+)"\/>/g).map(id => {
      const target = groups(rels, /<Relationship Id="(rId\d+)" Type="[^"]+\/chart" Target="(charts\/\w+\.xml)"\/>/g)
        .find(([relId]) => id === relId)?.[1] ?? null;
      return { id, target, partSha256: target && parts[`word/${target}`] ? digest(parts[`word/${target}`]) : null };
    }),
    paragraphCount: ids(/(<w:p>)/g).length,
  };
}

export function reviewDocxCopy(original, candidate, { originalSha256, oldText, newText }) {
  requireThat(digest(original) === originalSha256 && [oldText, newText].every(str => /^[A-Za-z .]+$/.test(str))
    && oldText !== newText, 'original pin or fixture edit scope does not match');
  const beforeParts = fixtureParts(original), afterParts = fixtureParts(candidate);
  const before = inspectFixture(beforeParts), after = inspectFixture(afterParts);
  requireThat(before.tracked.length && before.headingLevels.length && before.comments.entries.length
    && [before.comments.start, before.comments.end, before.comments.ref].every(ids => same(ids, before.comments.entries))
    && before.charts.length && before.charts.every(chart => chart.partSha256), 'unanchored or incomplete source fixture');
  const source = beforeParts[docPath];
  const paragraph = value => `<w:p><w:r><w:t>${value}</w:t></w:r></w:p>`;
  const oldParagraph = paragraph(oldText), newParagraph = paragraph(newText);
  requireThat(source.split(oldParagraph).length === 2 && !source.includes(newParagraph), 'expected one exact, unique paragraph edit');
  const changedParts = [...new Set([...Object.keys(beforeParts), ...Object.keys(afterParts)])].filter(name => {
    const expected = name === docPath ? source.replace(oldParagraph, newParagraph) : beforeParts[name];
    return expected !== afterParts[name];
  });
  const observations = Object.keys(before).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return { originalSha256, candidateSha256: digest(candidate), before, after, changedParts, observations,
    status: changedParts.length === 0 ? 'fixture-structure-preserved' : 'rejected' };
}
