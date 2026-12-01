import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function read(snapshot) {
  if (typeof snapshot?.bytes !== 'string' || Buffer.byteLength(snapshot.bytes) > 32768 || sha(snapshot.bytes) !== snapshot.revision) {
    throw new Error('Invalid or changed fixture');
  }
  const value = JSON.parse(snapshot.bytes);
  if (JSON.stringify(value) !== snapshot.bytes || !/^toy-[a-z0-9-]+$/.test(value?.id)) throw new Error('Expected canonical toy fixture');
  return value;
}
function locate(snapshot, doc, locator, start = 0, end = doc.text.length) {
  return { source: doc.id, revision: snapshot.revision, locator, start, end, text: doc.text.slice(start, end) };
}

export function chapterMap(snapshot) {
  const doc = read(snapshot);
  const nodes = doc.sections.map(({ locator, text, author }) => text === null
    ? { locator, source: doc.id, revision: snapshot.revision, kind: 'unresolved', reason: 'unreadable' }
    : { kind: 'author-statement', author, ...locate(snapshot, { id: doc.id, text }, locator) });
  if (new Set(nodes.map(node => node.locator)).size !== nodes.length) throw new Error('Duplicate chapter locator');
  const pairs = doc.conflicts.map(([left, right]) => {
    const a = nodes.find(node => node.locator === left);
    const b = nodes.find(node => node.locator === right);
    if (!a || !b || a === b || [a, b].some(node => node.kind !== 'author-statement')) throw new Error('Conflict requires two readable statements');
    return { kind: 'analyst-inference', relation: 'conflict', basis: [left, right] };
  });
  return { nodes, pairs };
}

// A fixture grammar, not a general patent parser. Each claim starts on a new line.
export function patentTrace(claimSnapshot, referenceSnapshot, scope, features) {
  const doc = read(claimSnapshot);
  const ref = read(referenceSnapshot);
  const exactScope = row => row.jurisdiction === scope.jurisdiction && row.date === scope.date;
  const parse = ({ id, text }) => {
    let start = 0;
    const rows = text.split('\n').map((line, i) => {
      const match = /^(\d+)\. (?:(depends on (\d+); )?)([a-z]+(?: [a-z]+)*(?:; [a-z]+(?: [a-z]+)*)*)$/u.exec(line);
      if (!match) throw new Error('Unsupported claim fixture grammar');
      const span = locate(claimSnapshot, { id, text }, `line ${i + 1}`, start, start + line.length);
      let cursor = start + line.length - match[4].length;
      const elements = match[4].split('; ').map(label => {
        const element = locate(claimSnapshot, { id, text }, span.locator, cursor, cursor + label.length);
        cursor += label.length + 2;
        return element;
      });
      const dependency = match[3] === undefined ? null : { type: 'depends-on', target: match[3],
        span: locate(claimSnapshot, { id, text }, span.locator, start + match[1].length + 2, start + match[1].length + match[2].length) };
      start += line.length + 1;
      return { number: match[1], kind: dependency ? 'dependent' : 'independent', span, dependency, elements };
    });
    const seen = new Set();
    for (const row of rows) {
      if (seen.has(row.number)) throw new Error('Duplicate claim number');
      if (row.dependency) row.dependency.status = seen.has(row.dependency.target) ? 'resolved' :
        rows.some(other => other.number === row.dependency.target) ? 'invalid-order' : 'dangling';
      seen.add(row.number);
    }
    return rows;
  };
  const selected = doc.documents.filter(exactScope);
  if (!selected.length || new Set(selected.map(row => row.id)).size !== selected.length) {
    throw new Error('Expected nonempty claim scope with unique source IDs');
  }
  const corpus = selected.map(row => ({ family: row.family, claims: parse(row) }));
  const referenceLines = [];
  let start = 0;
  for (const [i, text] of ref.text.split('\n').entries()) {
    if (text) referenceLines.push(locate(referenceSnapshot, ref, `line ${i + 1}`, start, start + text.length));
    start += text.length + 1;
  }
  const trace = corpus.flatMap(({ claims }) => claims.flatMap(row => row.elements.map(element => {
    const matches = referenceLines.filter(span => span.text === element.text);
    return { claim: element, matches, status: matches.length ? 'observed-match' : 'unknown',
      ...(matches.length ? {} : { resolution: 'owner-review', inspectedSource: ref.id, inspectedRevision: referenceSnapshot.revision }) };
  })));
  const featureMap = features.map(({ feature, candidate }) => {
    const spansFor = label => corpus.flatMap(({ family, claims }) => claims.flatMap(({ elements }) =>
      elements.filter(el => el.text === label).map(span => ({ family, span }))));
    const exact = spansFor(feature);
    const possible = candidate ? spansFor(candidate) : [];
    return { feature, status: exact.length ? 'exact' : possible.length ? 'uncertain' : 'no-match-in-reviewed-corpus',
      evidence: exact.length ? exact : possible };
  });
  const callouts = new Map();
  for (const span of referenceLines) {
    const match = /^(FIG\. \d+): (\d+) = ([a-z ]+)$/u.exec(span.text);
    if (match) {
      if (!callouts.has(match[2])) callouts.set(match[2], []);
      callouts.get(match[2]).push({ label: match[3], figure: match[1], span });
    }
  }
  const conflicts = [...callouts].filter(([, rows]) => new Set(rows.map(row => row.label)).size > 1)
    .map(([numeral, evidence]) => ({ numeral, evidence, resolution: 'owner-review' }));
  return { scope: { jurisdiction: scope.jurisdiction, date: scope.date, families: corpus.map(({ family }) => family) },
    corpus, trace, featureMap, conflicts };
}

export function authorityMap(snapshot, asOf) {
  const doc = read(snapshot);
  const opinions = new Map(doc.opinions.map((opinion, i) => [opinion.id, { opinion, i }]));
  const courts = new Map(doc.courts.map(court => [court.id, court]));
  const controlling = doc.courts.filter(court => court.jurisdiction === doc.jurisdiction && court.controls);
  if (opinions.size !== doc.opinions.length || courts.size !== doc.courts.length || controlling.length !== 1 ||
      new Set(doc.dockets.map(row => row.id)).size !== doc.dockets.length) {
    throw new Error('Ambiguous fixture docket, opinion, or court IDs');
  }
  const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  if (!validDate(asOf)) throw new Error('Invalid assessment date');
  const rows = doc.dockets.map(({ id, opinionId }, docketIndex) => {
    const docket = { id, opinionId, locator: `/dockets/${docketIndex}`, source: doc.id, revision: snapshot.revision };
    const joined = opinions.get(opinionId);
    if (!joined) return { docket, availability: 'unavailable', treatment: 'unknown' };
    const { opinion, i } = joined;
    const court = courts.get(opinion.court);
    if (!court || !validDate(opinion.date) || opinion.date > asOf) throw new Error('Opinion not usable as of fixture date');
    const evidence = (index, key, text, source) => locate(snapshot, { id: source, text }, `/${key}/${index}/text`);
    const span = (key, text) => locate(snapshot, { id: opinionId, text }, `/opinions/${i}/${key}`);
    const vacaturs = doc.treatments.flatMap((event, j) => event.target === opinionId && event.type === 'vacatur' &&
        validDate(event.date) && event.date >= opinion.date && event.date <= asOf && event.text.trim()
      ? [{ date: event.date, evidence: evidence(j, 'treatments', event.text, doc.id) }] : []);
    return { docket, availability: 'held', court: court.id, jurisdiction: court.jurisdiction,
      relationship: court.id === controlling[0].id ? 'controlling-court' :
        court.jurisdiction === doc.jurisdiction ? 'same-jurisdiction' : 'persuasive',
      citations: [...new Set(doc.citations.filter(row => row.opinionId === opinionId).map(row => row.citation))],
      holding: span('holding', opinion.holding), secondary: span('secondary', opinion.secondary),
      treatment: vacaturs.length ? 'vacated' : 'unknown',
      authorityUse: vacaturs.length ? 'unusable-as-of' : 'not-established', vacaturs };
  });
  return { asOf, jurisdiction: doc.jurisdiction, controllingCourt: controlling[0].id, rows };
}

export function heldBrief(snapshots, { topic, tentative }) {
  if (!Array.isArray(snapshots) || snapshots.length !== 2) throw new Error('Expected two held toy sources');
  const sources = snapshots.map(read);
  if (new Set(sources.map(source => source.id)).size !== sources.length) throw new Error('Duplicate held source ID');
  const fields = name => sources.flatMap(({ id, observations }, i) => observations.flatMap((row, j) =>
    row.topic === topic && row.field === name && typeof row.text === 'string' && row.text.trim()
      ? [locate(snapshots[i], { id, text: row.text }, `/observations/${j}/text`)] : []));
  const facts = fields('fact');
  const basis = fields('context');
  const denominator = fields('denominator');
  return { facts: facts.map(evidence => ({ kind: 'direct-fact', evidence })),
    inference: basis.length && facts.length ? { kind: 'tentative-inference', text: tentative, basis: [...facts, ...basis] } : null,
    denominator: { status: denominator.length ? 'reported' : 'unknown', evidence: denominator },
    externalVerification: 'not-run' };
}
