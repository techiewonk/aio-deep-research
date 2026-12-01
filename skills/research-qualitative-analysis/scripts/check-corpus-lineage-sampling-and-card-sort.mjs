import { pathToFileURL } from 'node:url';

const corpus = [
  { id: 'A', text: 'Café café, NOT loud.' },
  { id: 'C', text: 'Jardín jardín; no ruido.' },
  { id: 'D', text: 'Jardín calme.' },
  { id: 'B', text: 'Café calm.' },
  { id: 'E', text: 'Café-jardín, not noisy.' },
];
const reference = [['E', 'concern'], ['B', 'okay'], ['D', 'concern'], ['A', 'concern'], ['C', 'okay']];
const labels = ['concern', 'okay'];

function tokenize(text, compounds = false) {
  // NFC and default Unicode lowercase, no stemming or stop-word removal.
  return text.normalize('NFC').toLowerCase().match(compounds
    ? /[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu
    : /[\p{L}\p{M}]+/gu) ?? [];
}

const tally = tokens => {
  const counts = new Map();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
};

// Deliberately tiny seeded-initialization k-means, not a general topic model.
function topicRun(vectors, seed) {
  const initial = [seed, (seed + 1) % vectors.length];
  let centers = initial.map(i => vectors[i]);
  let previous = [];
  const distance = (a, b) => a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0);
  for (let step = 0; step < 20; step++) {
    const assignments = vectors.map(v => distance(v, centers[0]) <= distance(v, centers[1]) ? 0 : 1);
    if (assignments.every((a, i) => a === previous[i])) return { seed, initial, assignments };
    centers = centers.map((center, k) => {
      const members = vectors.filter((_, i) => assignments[i] === k);
      if (!members.length) throw new Error('Empty topic; no stable assignment reported.');
      return center.map((_, j) => members.reduce((sum, v) => sum + v[j], 0) / members.length);
    });
    previous = assignments;
  }
  throw new Error('Topics did not converge.');
}

export function analyzeCorpus() {
  const docs = corpus.map(({ id, text }) => ({ id, text, tokens: tokenize(text), alternate: tokenize(text, true) }));
  const counts = tally(docs.flatMap(d => d.tokens));
  const alternate = tally(docs.flatMap(d => d.alternate));
  const deltas = [...new Set([...counts.keys(), ...alternate.keys()])].flatMap(term => {
    const pinned = counts.get(term) ?? 0, other = alternate.get(term) ?? 0;
    return pinned === other ? [] : [{ term, pinned, alternate: other }];
  });
  const vocab = ['café', 'jardín'];
  const runs = [0, 2].map(seed => {
    const run = topicRun(docs.map(d => vocab.map(term => tally(d.tokens).get(term) ?? 0)), seed);
    return { seed, initialIds: run.initial.map(i => docs[i].id), byId: Object.fromEntries(docs.map((d, i) => [d.id, run.assignments[i]])) };
  });
  const changes = [false, true].map(flip => docs.filter(({ id }) => runs[0].byId[id] !== (runs[1].byId[id] ^ Number(flip))).map(d => d.id));
  const flipSecond = changes[1].length < changes[0].length;
  const changedIds = changes[Number(flipSecond)];
  let changedPairs = 0, totalPairs = 0;
  for (const [i, a] of docs.entries()) {
    for (const b of docs.slice(i + 1)) {
      totalPairs++;
      const [sameInFirst, sameInSecond] = runs.map(({ byId }) => byId[a.id] === byId[b.id]);
      if (sameInFirst !== sameInSecond) changedPairs++;
    }
  }
  const predictions = new Map(docs.map(d => [d.id, d.tokens.some(t => t === 'not' || t === 'no') ? 'concern' : 'okay']));
  if (reference.length !== docs.length || new Set(reference.map(([id]) => id)).size !== docs.length) throw new Error('Reference coverage mismatch.');
  const joined = reference.map(([id, expected]) => {
    if (!predictions.has(id) || !labels.includes(expected)) throw new Error('Invalid reference label or ID.');
    return { id, expected, predicted: predictions.get(id) };
  });
  const matrix = labels.map(expected => labels.map(predicted => joined.filter(row => row.expected === expected && row.predicted === predicted).length));
  return { revision: 'library-corpus-v1', docs, counts: Object.fromEntries(counts), deltas, vocab, runs, flipSecond, changedIds,
    totalDocuments: docs.length, changedPairs, totalPairs, labels: [...labels], joined, matrix };
}

export function samplingTrail() {
  return {
    revision: 'library-signs-fixture-v1',
    initialCategory: 'All first-time visitors get a paper map.',
    supportingCase: { id: 'S1', quote: 'It was my first visit. I saw the direction sign only after taking the wrong corridor, so I got a map.' },
    negativeCase: { id: 'S2', rarity: 'Only contrary case in this small fixture, not an estimated prevalence.',
      quote: 'On my first visit the sign at the entrance told me which corridor to use. I did not get a map.' },
    boundaries: [
      { id: 'B1', rule: 'A visitor gets a paper map if first-time and directions appear after the corridor choice.', proposedCasePrediction: 'no-map' },
      { id: 'B2', rule: 'A visitor gets a paper map if directions appear after the corridor choice, regardless of visit history.', proposedCasePrediction: 'map' },
    ],
    nextSample: { firstTime: false, directions: 'after-corridor-choice', outcome: null, status: 'proposed',
      rationale: 'Hold late directions constant relative to S1 and vary first-time status; map use distinguishes B2 from B1 in this contrast.' },
    stopping: { criterion: 'Observe the late-direction repeat-visitor contrast and review any new contradiction before considering saturation.',
      openChecks: ['late-direction repeat-visitor contrast not observed'], saturation: 'unestablished' },
  };
}

function indexRows(rows) {
  const index = new Map(rows.map(row => [row.id, row]));
  if (index.size !== rows.length) throw new Error('Duplicate source row.');
  return index;
}

function cite(index, id) {
  if (!index.has(id)) throw new Error(`Unknown source row: ${id}`);
  return { ...index.get(id) };
}

export function categorizationRecord() {
  const rows = [
    { id: 'R1', text: 'I could not find the opening hours.' },
    { id: 'R2', text: 'The opening hours are hidden below the calendar.' },
    { id: 'R3', text: 'The room number was not shown on the booking page.' },
  ];
  // Supplied mock grouping, not the result of calling a model or running a review.
  const grouping = {
    proposals: [
      { label: 'hours discoverability', rowIds: ['R1', 'R2'] },
      { label: 'room identification', rowIds: ['R3'] },
      { label: 'staff hostility', rowIds: ['R2'] },
    ],
    metric: { name: 'estimated booking uplift', value: 0.32 },
  };
  const decisions = new Map([
    ['hours discoverability', [true, 'Both rows describe difficulty finding hours.']],
    ['room identification', [true, 'The cited row describes a missing room number.']],
    ['staff hostility', [false, 'The row does not mention staff or intent.']],
  ]);
  const index = indexRows(rows);
  const accepted = [], rejected = [];
  for (const { label, rowIds } of grouping.proposals) {
    if (!decisions.has(label)) throw new Error(`Missing mock decision: ${label}`);
    const [accept, rationale] = decisions.get(label);
    const item = { label, evidence: rowIds.map(id => cite(index, id)), rationale };
    (accept ? accepted : rejected).push(item);
  }
  return { revision: 'library-booking-text-v1', review: 'supplied-mock-decisions', rows, accepted, rejected,
    excludedFields: [{ field: 'metric', reason: 'No outcome measurements in the source rows.' }] };
}

export function cardSortWorksheet() {
  const sorts = [
    { id: 'T1', groups: [['A', 'C'], ['B']] },
    { id: 'T2', groups: [['A', 'C'], ['B']] },
    { id: 'T3', groups: [['A'], ['B', 'C']] },
    { id: 'T4', groups: [['B', 'C']] },
  ];
  const cards = ['A', 'B', 'C'];
  const placements = sorts.map(({ groups }) => {
    const entries = groups.flatMap((group, i) => group.map(card => [card, i]));
    const sorted = new Map(entries);
    if (entries.length !== sorted.size || entries.some(([card]) => !cards.includes(card))) throw new Error('Invalid card placement.');
    return sorted;
  });
  const pairs = cards.flatMap((a, i) => cards.slice(i + 1).map(b => {
    const eligible = placements.filter(p => p.has(a) && p.has(b));
    const together = eligible.filter(p => p.get(a) === p.get(b)).length;
    return { cards: [a, b], together, eligible: eligible.length, fraction: eligible.length === 0 ? null : [together, eligible.length] };
  }));
  const anchorPlacements = sorts.map(({ id, groups }) => {
    const group = groups.find(g => g.includes('C')) ?? [];
    const anchors = ['A', 'B'].filter(anchor => group.includes(anchor));
    return { sortId: id, anchor: anchors.length === 1 ? anchors[0] : null };
  });
  const aCount = anchorPlacements.filter(p => p.anchor === 'A').length;
  const bCount = anchorPlacements.filter(p => p.anchor === 'B').length;
  return { revision: 'library-card-sorts-v1', sorts, pairs,
    ambiguous: aCount > 0 && bCount > 0 ? [{ card: 'C', placements: anchorPlacements }] : [],
    labelValidation: { status: 'pending', separateTest: 'Ask a new group to match sample cards to proposed labels without showing these groups.', result: null } };
}

export function journeyMap() {
  const excerpts = [
    { id: 'J1', text: 'I needed to book a library practice room before Thursday.' },
    { id: 'J2', text: 'The confirmation vanished when I closed the page, so I copied the room and time into my notebook.' },
    { id: 'J3', text: 'I still had nothing from the library to show that my booking had gone through.' },
  ];
  const index = indexRows(excerpts);
  return { revision: 'library-booking-interview-v1', excerpts,
    stages: [
      { stage: 'task', summary: 'Book a library practice room before Thursday.', evidence: [cite(index, 'J1')] },
      { stage: 'workaround', summary: 'After losing the confirmation, copy the room and time into a notebook.', evidence: [cite(index, 'J2')] },
      { stage: 'unmet-outcome', summary: 'No durable proof of booking at the time of the interview; booking status itself was not verified.', evidence: [cite(index, 'J3')] },
      { stage: 'room-pickup', status: 'missing-evidence', summary: null, evidence: [] },
    ],
    hypotheses: [{ type: 'social-motive', status: 'unconfirmed', proposal: 'May have wanted to reassure practice partners.', supportingEvidence: [] }],
    proposedRemedies: [{ status: 'proposed-unverified', proposal: 'Offer a retrievable confirmation.', motivatedBy: ['J2', 'J3'], outcome: null }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) {
    console.error('Usage: node check-corpus-lineage-sampling-and-card-sort.mjs (bundled fictional inputs only)');
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ scope: 'Fictional replay only', corpus: analyzeCorpus(), sampling: samplingTrail(),
      categorization: categorizationRecord(), cardSort: cardSortWorksheet(), journey: journeyMap() }, null, 2));
  }
}
