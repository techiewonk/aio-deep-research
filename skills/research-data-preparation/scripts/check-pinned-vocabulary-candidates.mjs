import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// These exact UTF-8 strings are the complete inputs. No caller-supplied sources.
const V1 = '{"revision":"workshop-v1","terms":[{"id":"ITEM:ARC","label":"Arc lamp","status":"active","aliases":["desk arc","reading light"]},{"id":"ITEM:CUBE","label":"Cube lamp","status":"active","aliases":["reading light"]},{"id":"ITEM:OLD","label":"Old sconce","status":"active","aliases":["wall light"]}]}';
const V2 = '{"revision":"workshop-v2","terms":[{"id":"ITEM:ARC","label":"Arc task lamp","status":"active","aliases":["desk arc","reading light"]},{"id":"ITEM:CUBE","label":"Cube lamp","status":"active","aliases":[]},{"id":"ITEM:OLD","label":"Old sconce","status":"obsolete","aliases":["wall light"],"replacements":["ITEM:ARC","ITEM:CUBE"]},{"id":"ITEM:STRIP","label":"Strip lamp","status":"active","aliases":[]}]}';
const EAST = '{"revision":"teaching-east-r3","entries":[["synonym","study glow","ITEM:ARC"],["stock-id","STOCK:01","ITEM:ARC"],["stock-id","STOCK:02","ITEM:ARC"]]}';
const WEST = '{"revision":"teaching-west-r8","entries":[["synonym","study glow","ITEM:CUBE"],["stock-id","STOCK:02","ITEM:CUBE"]]}';

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
const hold = text => {
  const data = JSON.parse(text);
  return { pin: { revision: data.revision, sha256: sha256(text) }, data };
};
const vocabularies = [V1, V2].map(hold);
const tables = [EAST, WEST].map(hold);
const samePin = (actual, expected) => actual?.revision === expected.revision && actual?.sha256 === expected.sha256;

function requireVocabulary(pin) {
  const snapshot = vocabularies.find(snapshot => samePin(pin, snapshot.pin));
  if (!snapshot) throw new Error('No exact held vocabulary pin');
  return snapshot;
}

export function fixturePins() {
  return {
    vocabularies: vocabularies.map(({ pin }) => ({ ...pin })),
    teaching: tables.map(({ pin }) => ({ ...pin })),
  };
}

function candidateState(candidates) {
  return candidates.length === 0 ? 'zero' : candidates.length === 1 ? 'one' : 'multiple';
}

function termMatch(input, kind, snapshot) {
  const vocabulary = { ...snapshot.pin };
  const { terms } = snapshot.data;
  const matches = terms.filter(term => kind === 'id' ? term.id === input : term.aliases.includes(input));
  const evidence = match => ({ vocabulary: { ...vocabulary }, matchedBy: match });
  const candidates = matches.flatMap(term => term.status === 'active'
    ? [{ id: term.id, label: term.label, evidence: evidence(kind) }]
    : term.replacements.map(id => ({ id, label: terms.find(target => target.id === id).label,
      evidence: { ...evidence('replacement'), obsoleteId: term.id, originalMatch: kind } })));
  return {
    input, kind, vocabulary,
    termStatus: matches.length === 0 ? 'unknown' : matches.length === 1 ? matches[0].status : 'multiple-matches',
    matchedTerms: matches.map(({ id, label, status }) => ({ id, label, status })),
    candidateState: candidateState(candidates), candidates,
  };
}

export function inspectTerm(pin, kind, input) {
  if (kind !== 'id' && kind !== 'alias') throw new Error('Expected id or alias lookup');
  return termMatch(input, kind, requireVocabulary(pin));
}

// No substitutions: registration requires an exact active ID in the requested snapshot.
export function checkRegistration(pin, { rowId, termId, originalLabel }) {
  if (![rowId, termId, originalLabel].every(value => typeof value === 'string' && value.length > 0)) {
    throw new Error('Expected row ID, term ID and original label');
  }
  const match = inspectTerm(pin, 'id', termId);
  const original = { rowId, termId, originalLabel };
  const disposition = match.termStatus === 'active' ? 'eligible' : `blocked-${match.termStatus}`;
  return { original, disposition, match,
    record: disposition === 'eligible' ? { ...original, vocabulary: { ...match.vocabulary } } : null };
}

// Recheck a serialized demo record under its own pin, never under the latest snapshot.
export function reloadRegistration(record) {
  const checked = checkRegistration(record.vocabulary, record);
  if (!checked.record) throw new Error(`Record cannot be reloaded: ${checked.disposition}`);
  return checked;
}

export function inspectTeaching(pins, kind, inputs) {
  if (kind !== 'synonym' && kind !== 'stock-id') throw new Error('Expected synonym or stock-id lookup');
  if (pins.length !== tables.length || !tables.every(({ pin }) => pins.some(expected => samePin(expected, pin)))) {
    throw new Error('Both exact held teaching table pins are required');
  }
  return inputs.map(input => {
    const sources = tables.map(({ pin, data }) => ({ ...pin,
      matchedIds: data.entries.filter(([type, value]) => type === kind && value === input).map(([, , id]) => id),
    }));
    const ids = [...new Set(sources.flatMap(source => source.matchedIds))];
    const candidates = ids.map(id => ({ id, evidence: sources.filter(source => source.matchedIds.includes(id))
      .map(({ revision, sha256 }) => ({ revision, sha256 })) }));
    return { input, kind, candidateState: candidateState(candidates), candidates, sources };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) throw new Error('This example takes no arguments');
  const pins = fixturePins();
  const [v1, v2] = pins.vocabularies;
  const original = { rowId: 'inventory-01', termId: 'ITEM:OLD', originalLabel: 'Old Sconce (as entered)' };
  const first = checkRegistration(v1, original);
  const second = checkRegistration(v2, { rowId: 'inventory-02', termId: 'ITEM:STRIP', originalLabel: 'Strip' });
  console.log(JSON.stringify({ pins, first, second, reloaded: reloadRegistration(JSON.parse(JSON.stringify(first.record))),
    obsolete: checkRegistration(v2, original),
    unknown: checkRegistration(v2, { rowId: 'inventory-03', termId: 'ITEM:MISSING', originalLabel: 'Unlisted lamp' }),
    aliases: ['desk arc', 'reading light', 'unlisted'].map(input => inspectTerm(v1, 'alias', input)),
    stockIds: inspectTeaching(pins.teaching, 'stock-id', ['STOCK:00', 'STOCK:01', 'STOCK:02']),
    synonyms: inspectTeaching(pins.teaching, 'synonym', ['study glow', 'unlisted']),
  }, null, 2));
}
