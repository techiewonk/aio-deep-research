import { digest } from './held-text-pins.mjs';
import { inspectRegions } from './check-declared-image-regions.mjs';

function need(ok, message) { if (!ok) throw new Error(message); }
const id = value => typeof value === 'string' && /^[\w.:-]{1,128}$/.test(value);
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && Buffer.from(value).toString() === value;
function pinned(bytes, sha256) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 1024 * 1024 && digest(bytes) === sha256,
    'Missing or changed held bytes');
}
function rows(input, max = 64) {
  need(Array.isArray(input) && input.length <= max, 'Invalid or oversized list');
  return input;
}
function index(input, key = 'id') {
  const map = new Map();
  for (const row of rows(input)) {
    need(id(row?.[key]) && !map.has(row[key]), `Invalid or duplicate ${key}`);
    map.set(row[key], row);
  }
  return map;
}

// A held page-text handoff, not a document parser or a confirmation of the supplied page states.
export function heldDocuments(documents) {
  const inventory = new Map();
  for (const doc of index(documents).values()) {
    pinned(doc.bytes, doc.sha256);
    need(id(doc.version) && ['full-copy', 'abstract-only'].includes(doc.depth) && rows(doc.pages).length, 'Invalid held document');
    const pages = doc.pages.map((page, i) => {
      need(page.physical === i + 1 && (page.printed === null || text(page.printed)), 'Invalid page inventory');
      need(['read', 'unread', 'unavailable'].includes(page.state), 'Invalid page state');
      if (page.state === 'read') {
        need(text(page.text) && text(page.method), 'Read page needs held text and its lineage');
        pinned(Buffer.from(page.text), page.textSha256);
      } else need(page.text == null && page.textSha256 == null, 'Unchecked page cannot supply read text');
      return { ...page };
    });
    const { version, sha256, depth } = doc;
    inventory.set(doc.id, { doc: { version, sha256, depth }, pages });
  }
  const get = key => {
    need(inventory.has(key), 'Unknown document');
    return inventory.get(key);
  };
  function locate({ source, page, line, start, end, quote }) {
    const { doc, pages } = get(source);
    const held = Number.isSafeInteger(page) && pages[page - 1];
    const raw = held?.state === 'read' && Number.isSafeInteger(line) && held.text.split(/\r?\n/u)[line - 1];
    const points = typeof raw === 'string' ? [...raw] : [];
    need(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end <= points.length &&
      start < end && text(quote) && points.slice(start, end).join('') === quote, 'Unmatched source span');
    return { source, version: doc.version, originalSha256: doc.sha256, physical: page, printed: held.printed,
      pageTextSha256: held.textSha256, method: held.method, line, start, end, quote };
  }
  function coverage(source) {
    const { doc, pages } = get(source);
    const pending = pages.find(page => page.state !== 'read');
    return { source, version: doc.version, originalSha256: doc.sha256, depth: doc.depth,
      pages: pages.map(({ physical, printed, state }) => ({ physical, printed, state })),
      complete: doc.depth === 'full-copy' && !pending,
      resumeAt: pending ? { physical: pending.physical, state: pending.state } : null };
  }
  return { locate, coverage };
}

export function documentReceipt(held, { sections, observations, references }) {
  const anchor = ({ name, at }) => ({ name, at: held.locate(at) });
  return {
    sections: rows(sections).map(anchor), observations: rows(observations).map(anchor),
    references: rows(references).map(at => ({ at: held.locate(at), state: 'unresolved', role: 'verification-candidate' })),
  };
}

// Root groups describe known copy lineage. Unknown lineage has no independent vote.
export function identityLedger(held, { records, hypotheses, dispute }) {
  const bySource = index(records, 'source');
  function root(source, visited = new Set()) {
    const row = bySource.get(source);
    need(row && !visited.has(source), 'Invalid record lineage');
    if (row.lineage === 'original' || row.lineage === 'unknown') {
      need(row.parent == null, 'Unexpected lineage parent');
      return row.lineage === 'original' ? source : null;
    }
    need(row.lineage === 'copy', 'Invalid lineage state');
    return root(row.parent, new Set([...visited, source]));
  }
  const groups = new Map([...bySource.keys()].map(source => [source, root(source)]));
  const rival = index(hypotheses);
  need(rival.size > 1 && dispute.hypotheses.length === rival.size &&
    new Set(dispute.hypotheses).size === rival.size && dispute.hypotheses.every(key => rival.has(key)), 'Expected distinct rival identities');
  return { hypotheses: [...rival.values()].map(({ id: hypothesis, evidence }) => {
    const observations = rows(evidence).map(loc => {
      need(groups.has(loc.source), 'Missing source lineage');
      return { at: held.locate(loc), independenceGroup: groups.get(loc.source), lineage: bySource.get(loc.source).lineage };
    });
    return { id: hypothesis, state: 'open', observations,
      independentCount: new Set(observations.filter(row => row.lineage === 'original').map(row => row.independenceGroup)).size };
  }), relationship: { label: dispute.label, hypotheses: [...dispute.hypotheses], state: 'open' } };
}

export function structuredIntake(snapshot, publicationIds) {
  pinned(snapshot.bytes, snapshot.sha256);
  const { release, entries } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(snapshot.bytes));
  need(id(release) && Array.isArray(entries) && entries.length <= 10000, 'Invalid held release');
  const counts = new Map(), seen = new Set();
  for (const row of entries) {
    need(id(row?.entryId) && id(row.publicationId) && !seen.has(row.entryId), 'Invalid or duplicate release entry');
    seen.add(row.entryId);
    counts.set(row.publicationId, (counts.get(row.publicationId) ?? 0) + 1);
  }
  const keys = rows(publicationIds);
  need(keys.every(id) && new Set(keys).size === keys.length, 'Invalid or duplicate requested identifier');
  return keys.map(publicationId => {
    const matches = counts.get(publicationId) ?? 0;
    return { publicationId, release, releaseSha256: snapshot.sha256, matches,
      route: matches ? 'held-structured' : 'manual-extraction' };
  });
}

export function relationLedger(held, { mentions, definitions, edges, cells }) {
  const nodes = new Map();
  for (const row of index(mentions).values()) {
    need(['reviewed', 'unresolved'].includes(row.decision) && (row.decision !== 'reviewed' || id(row.canonical)), 'Invalid mention decision');
    nodes.set(row.id, { id: row.id, at: held.locate(row.at), decision: row.decision,
      canonical: row.decision === 'reviewed' ? row.canonical : null });
  }
  const defined = [...index(definitions).values()].map(({ id: concept, term, at }) => ({ id: concept, term, at: held.locate(at) }));
  const definitionsByTerm = Map.groupBy(defined, row => row.term);
  const conflicts = [...definitionsByTerm].flatMap(([term, all]) =>
    new Set(all.map(row => row.at.quote)).size > 1 ? [{ term, concepts: all.map(row => row.id), state: 'potential-conflict' }] : []);
  const endpoint = key => {
    if (nodes.has(key)) return nodes.get(key).canonical;
    need(defined.some(row => row.id === key), 'Unknown endpoint');
    return key;
  };
  const relations = [...index(edges).values()].map(row => {
    need(['negated', 'uncertain', 'asserted'].includes(row.state), 'Invalid relation state');
    const fromCanonical = endpoint(row.from), toCanonical = endpoint(row.to);
    return { id: row.id, from: row.from, to: row.to, fromCanonical, toCanonical, predicate: row.predicate,
      at: held.locate(row.at), state: row.state === 'asserted' && (!fromCanonical || !toCanonical) ? 'uncertain' : row.state };
  });
  return { mentions: [...nodes.values()], definitions: defined, conflicts, relations,
    asserted: relations.filter(row => row.state === 'asserted'),
    cells: rows(cells).map(({ entity, property }) => ({ entity: held.locate(entity), property: held.locate(property),
      entityState: 'ambiguous', canonical: null, unit: null, unitState: 'missing-in-held-cell' })) };
}

function edits(before, after) {
  const b = [...after];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const a of before) {
    const next = [prev[0] + 1];
    b.forEach((letter, i) => { next[i + 1] = Math.min(prev[i + 1] + 1, next[i] + 1, prev[i] + Number(a !== letter)); });
    prev = next;
  }
  return prev.at(-1);
}

export function transcriptionReceipt({ original, pages }) {
  pinned(original.bytes, original.sha256);
  let beforeErrors = 0, afterErrors = 0, goldCharacters = 0;
  const regions = rows(pages).flatMap((page, i) => {
    need(page.physical === i + 1 && (page.printed === null || text(page.printed)) && text(page.transcriptionMethod), 'Invalid scan page');
    pinned(page.image, page.imageSha256);
    const declarations = [...index(page.regions).values()];
    const locators = inspectRegions(page.image, { imageSha256: page.imageSha256,
      regions: declarations.map(({ id, box, gold, raw }) => {
        need(Array.isArray(box) && box.length === 4 && box.every(x => Number.isSafeInteger(x) && x >= 0) &&
          box[2] > 0 && box[3] > 0, 'Invalid scan region');
        return { id, box, reference: gold ?? '', transcription: raw ?? '' };
      }) });
    return declarations.map((region, j) => {
      const at = { ...locators[j].locator, originalSha256: original.sha256, physical: page.physical, printed: page.printed };
      const lineage = { method: page.transcriptionMethod, goldSha256: null, rawSha256: null, correctedSha256: null };
      if (region.state === 'illegible') {
        need(region.raw == null && region.gold == null && region.corrected == null, 'Illegible region cannot invent text');
        return { at, lineage, state: 'unresolved', before: null, after: null, reason: 'illegible' };
      }
      need(region.state === 'legible' && [region.raw, region.gold, region.corrected].every(s => text(s) && [...s].length <= 256),
        'Invalid transcription observation');
      const [before, after] = [edits(region.raw, region.gold), edits(region.corrected, region.gold)];
      beforeErrors += before; afterErrors += after; goldCharacters += [...region.gold].length;
      return { at, lineage: { ...lineage, goldSha256: digest(region.gold), rawSha256: digest(region.raw),
        correctedSha256: digest(region.corrected) }, state: 'scored', before: region.raw, after: region.corrected,
        errors: { before, after } };
    });
  });
  return { originalSha256: original.sha256, regions, beforeErrors, afterErrors, goldCharacters };
}

export function scanTranslation(receipt, selections) {
  return rows(selections).map(({ physical, region, text: translated }) => {
    const row = receipt.regions.find(item => item.at.physical === physical && item.at.region === region);
    need(row, 'Unknown scan region');
    if (row.state === 'unresolved') need(translated == null, 'Unresolved region cannot produce translated text');
    else need(text(translated), 'Translation excerpt missing');
    return { original: row.at, originalTextSha256: row.lineage.correctedSha256,
      text: row.state === 'unresolved' ? '[unresolved: illegible]' : translated,
      state: row.state === 'unresolved' ? 'unresolved' : 'pending-translation-review' };
  });
}

export function readingSession(held, { source, fields, premises, translations = [] }) {
  const coverage = held.coverage(source);
  const at = loc => {
    need(loc.source === source, 'Reading entry must anchor to its own paper');
    return held.locate(loc);
  };
  return { coverage, fields: Object.fromEntries(Object.entries({ design: null, sample: null, assumptions: null, ...fields }).map(([name, loc]) => {
    const locator = loc && !(coverage.depth === 'abstract-only' && name === 'assumptions') ? at(loc) : null;
    return [name, locator ? { state: 'located', at: locator } : { state: 'pending', at: null }];
  })), translations: rows(translations).map(row => {
    need(text(row.text), 'Translation excerpt missing');
    return { original: at(row.at), text: row.text, state: 'pending-translation-review' };
  }), premises: [...index(premises).values()].map(row => {
    need(['reviewed', 'open'].includes(row.state), 'Invalid premise state');
    return { id: row.id, state: row.state, kind: row.kind, at: at(row.at) };
  }) };
}

export function foundationBrief(sessions) {
  const latest = new Map();
  for (const session of rows(sessions)) {
    const { source, originalSha256, version } = session.coverage;
    const prior = latest.get(source);
    need(!prior || (prior.coverage.version === version && prior.coverage.originalSha256 === originalSha256), 'Reading revision changed');
    const entries = new Map(prior?.premises.map(row => [row.id, row]));
    for (const row of session.premises) entries.set(row.id, row);
    latest.set(source, { ...session, premises: [...entries.values()] });
  }
  const papers = [...latest.values()];
  const entries = papers.flatMap(row => row.premises.map(premise => ({ ...premise, source: row.coverage.source })));
  return { coverage: papers.map(row => row.coverage),
    premises: entries.filter(row => row.state === 'reviewed' && row.kind === 'premise'),
    pending: entries.filter(row => row.state === 'open') };
}
