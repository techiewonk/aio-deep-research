// Offline R16 review for fictional workshop and office records only.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { screenerReport } from './check-scoring-invariance-and-screener-routing.mjs';

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const sha256 = value => createHash('sha256').update(value).digest('hex');

export function reviewSurvey() {
  const construct = 'independent form navigation';
  const roster = { id: 'workshop-signup@3', boundary: 'June fictional workshops; one row per listed attendee' };
  const target = { id: 'workshop-attendance@3', boundary: 'all June attendees, including walk-ins' };
  const items = [
    { id: 'NAV-1', construct, statement: 'I found the workshop form without help.', key: 'direct' },
    { id: 'NAV-2', construct, statement: 'I needed help finding the workshop form.', key: 'reverse' },
  ];
  const raw = [5, 2];
  const keyed = raw.map((x, i) => items[i].key === 'reverse' ? 6 - x : x);
  // The frame census in this fixture invited every listed unit; rates use attempts.
  const strata = [
    { id: 'morning', targetCount: 50, frameCount: 40, responded: 30 },
    { id: 'evening', targetCount: 50, frameCount: 25, responded: 10 },
  ].map(row => ({ ...row, frame: roster.id, invitations: row.frameCount, uncovered: row.targetCount - row.frameCount,
    responseRate: row.responded / row.frameCount }));
  return { construct, roster, target, items, score: { rule: 'mean of both keyed answers on 1–5 scale', raw, keyed, value: mean(keyed) },
    strata, undercoverage: strata.filter(x => x.uncovered > 0).map(x => x.id),
    differentialNonresponse: new Set(strata.map(x => x.responseRate)).size > 1,
    scope: 'Describe respondents in each signup stratum only; neither full frame nor all attendees are represented without additional assumptions and evidence.' };
}

export function reviewPilot() {
  const anchors = ['strongly disagree', 'disagree', 'neutral', 'agree', 'strongly agree'];
  const content = {
    revisions: [
      { before: 'This excellent form was clear, right?', draftIds: ['CLARITY'], issue: 'leading' },
      { before: 'The form was easy and I was confident I filed it.', draftIds: ['EASE', 'CONF'], issue: 'double-barrelled' },
    ],
    items: [
      { id: 'CLARITY', construct: 'instruction clarity', statement: 'The form instructions were clear.' },
      { id: 'EASE', construct: 'ease of use', statement: 'The form was easy to use.' },
      { id: 'CONF', construct: 'confidence in submission', statement: 'I was confident my form was submitted.' },
    ],
    polarity: { item: 'CONF', original: [...anchors].reverse(), revised: anchors },
    order: { item: 'EASE', comparison: 'before versus after displaying an example submission',
      fixtureResponses: { before: [2, 3], after: [4, 5] }, disposition: 'flag order sensitivity; put item before example and retest' },
  };
  const attempts = [ { id: 'INV-A', delivered: true }, { id: 'INV-B', delivered: false }, { id: 'INV-C', delivered: true } ];
  return { content, logistics: { attempts, delivered: attempts.filter(row => row.delivered).length,
    denominator: attempts.length, failed: attempts.filter(row => !row.delivered).map(row => row.id) } };
}

export function reviewScreener({ fastTrack = true, capacity = 3, cueing = true, availableBeforeRecruitment = false } = {}) {
  const baseline = screenerReport({ fastTrack });
  const criteria = [
    { id: 'RECENT-ACTIVITY', field: 'chart.activityScore', rationale: 'find recent form users', observableBeforeRecruitment: true },
    { id: 'CHECKLIST', field: 'chart.checklistComplete', rationale: 'check familiarity with the workshop form', observableBeforeRecruitment: true },
    { id: 'FOLLOWUP', field: 'followup.completed', rationale: 'draft asks for a later workshop result', observableBeforeRecruitment: availableBeforeRecruitment },
  ];
  const quota = { id: 'NORTH-RECENT', site: 'fictional North site', criterion: 'RECENT-ACTIVITY', requested: 5, available: capacity };
  const activity = criteria[0];
  const issues = baseline.records.flatMap(record => record.issues.map(issue => ({ record: record.id, ...issue,
    criteria: criteria.filter(c => c.field === issue.field || issue.fields?.includes(c.field)).map(c => c.id),
    quotas: [issue.field, ...(issue.fields ?? [])].includes(activity.field) ? [quota.id] : [] })));
  if (cueing) issues.push({ reason: 'answer-cue', field: activity.field, criteria: [activity.id], quotas: [quota.id],
    draft: 'You filled in enough forms to qualify, right?', revision: 'How many workshop forms did you fill in during the stated period?' });
  for (const c of criteria.filter(c => !c.observableBeforeRecruitment)) {
    issues.push({ reason: 'unobservable-before-recruitment', field: c.field, criteria: [c.id] });
  }
  if (quota.available < quota.requested) issues.push({ reason: 'site-quota-infeasible', quotas: [quota.id], criteria: [quota.criterion], site: quota.site });
  return { criteria, quota, issues, status: issues.length ? 'pending' : 'clears-fixture-gate-only', ownerReview: 'not performed' };
}

const profiles = [
  { mode: 'paper', time: 'day' }, { mode: 'digital', time: 'day' }, { mode: 'paper', time: 'evening' },
];
const profileKey = ({ mode, time }) => `${mode}:${time}`;
const supported = new Set(profiles.map(profileKey));
const comparators = ['desk pickup', 'self-service shelf'];

function randomizer(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
}

function shuffle(values, random) {
  const rows = [...values];
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows;
}

function meanSE(xs) {
  const average = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - average) ** 2, 0) / ((xs.length - 1) * xs.length));
}

export function reviewConjoint({ seed = 8041 } = {}) {
  const random = randomizer(seed);
  const seededViolations = comparators.map((comparator, i) => ({ id: `forbidden-${i + 1}`,
    focal: { mode: 'digital', time: 'evening' }, comparator }));
  const allowed = pair => supported.has(profileKey(pair.focal)) && comparators.includes(pair.comparator);
  // In each subgroup, four blocks of three fictional respondents share the
  // response rule within a block. Assign one of each legal focal profile per block.
  const responses = { new: [1, 3, 2], returning: [2, 1, 3] };
  const tasks = Object.entries(responses).flatMap(([group, successCounts]) =>
    Array.from({ length: 4 }, (_, block) => shuffle(profiles, random).flatMap((profile, i) => {
      const chosen = +(block < successCounts[profiles.indexOf(profile)]);
      return shuffle([...comparators, ...comparators], random).map((comparator, repeat) => ({ focal: { ...profile },
        chosen, group, respondent: `${group}-${block + 1}-${i + 1}`, task: repeat + 1, comparator,
        focalPosition: random() < 0.5 ? 'left' : 'right' }));
    })).flat());
  const candidates = [...tasks, ...seededViolations];
  const rejected = candidates.filter(pair => !allowed(pair));
  const analyzed = candidates.filter(allowed);
  const subgroups = Object.keys(responses).map(group => {
    const rows = analyzed.filter(task => task.group === group);
    const cellMeans = Object.fromEntries(profiles.map(profile => {
      const key = profileKey(profile);
      return [key, mean(rows.filter(task => profileKey(task.focal) === key).map(task => task.chosen))];
    }));
    const focal = rows.filter(task => task.focal.mode === 'digital');
    const respondentMeans = [...Map.groupBy(focal, task => task.respondent).values()].map(groupRows => mean(groupRows.map(x => x.chosen)));
    return { group, cellMeans,
      // Average within mode over the design distribution of the permitted profiles.
      marginalMeans: { paper: mean([cellMeans['paper:day'], cellMeans['paper:evening']]), digital: cellMeans['digital:day'] },
      amceDay: { level: 'digital', reference: 'paper', time: 'day', value: cellMeans['digital:day'] - cellMeans['paper:day'] },
      digitalMeanPrecision: { independentUnit: 'respondent', respondentCount: respondentMeans.length, taskCount: focal.length,
        respondentSE: meanSE(respondentMeans), naiveTaskSE: meanSE(focal.map(task => task.chosen)), issue: 'repeated tasks treated as independent overstate precision' } };
  });
  return { seed, comparators, support: profiles.map(profileKey), rejected, tasks: analyzed, subgroups,
    amceSupport: 'Digital vs paper at day only, averaging both comparators equally; no evening mode contrast.',
    amie: { terms: ['mode', 'time'], status: 'not-identified', missing: 'digital:evening' } };
}

// Scope-limited in-process fixture. No input channel, real data, destination I/O or authorization lookup.
export function createSubmissionFixture() {
  const instrument = 'desk-workshop-form@1';
  const destination = 'fictional-review-tray';
  const receipts = new Map();
  function submit({ id, version, answers, sink }) {
    if (sink !== destination) return { status: 'denied' };
    if (version !== instrument || !['trial-1', 'trial-2'].includes(id)) return { status: 'invalid-fixture' };
    if (!['paper', 'digital'].includes(answers?.format) || Object.keys(answers).length !== 1) {
      return { status: 'invalid', field: 'format', message: 'Select paper or digital.' };
    }
    const digest = sha256(JSON.stringify([instrument, id, destination, answers.format]));
    if (receipts.has(id)) {
      const receipt = receipts.get(id);
      return receipt.payloadSha256 === digest ? { status: 'replayed', receipt } : { status: 'conflicting-retry' };
    }
    const receipt = Object.freeze({ id, instrument, destination, payloadSha256: digest });
    receipts.set(id, receipt);
    return { status: 'accepted-fixture-only', receipt };
  }
  return { instrument, destination, submit, readSink: sink => sink === destination ? [...receipts.values()] : [] };
}

export function reviewRanking() {
  const options = [ { id: 'portable-counter', ease: 5, simplicity: 5, slots: 4 },
    { id: 'wall-shelf', ease: 3, simplicity: 4, slots: 2 } ];
  const rank = (rows, score) => rows.map(row => ({ id: row.id, score: score(row) })).sort((a, b) => b.score - a.score);
  const availableSlots = 2;
  return { initial: rank(options, row => row.ease + row.simplicity),
    overlap: { axes: ['ease', 'simplicity'], rationale: 'both scores describe the same setup steps', merged: 'setup effort rating' },
    addedConstraint: { scenario: 'shared workshop counter', resource: 'free slots', maximum: availableSlots },
    excluded: options.filter(row => row.slots > availableSlots).map(({ id, slots }) => ({ id, slots })),
    revised: rank(options.filter(row => row.slots <= availableSlots), row => mean([row.ease, row.simplicity])) };
}

export function reviewLearning() {
  const objectives = [ { id: 'LOGIN', kind: 'engagement', taught: false }, { id: 'SORT', kind: 'learning', taught: true },
    { id: 'MERGE', kind: 'learning', taught: false } ];
  const intervention = { id: 'desk-card-lesson@1', activities: ['worked sorting example', 'practice on distinct cards'], objectives: ['SORT'] };
  const items = [
    { id: 'login-count', objective: 'LOGIN', source: 'platform-log', authorized: false },
    { id: 'caption-answer', objective: 'SORT', source: 'exit-item', authorized: true, cue: 'caption repeats answer', correct: 6, attempted: 6 },
    { id: 'novel-sort', objective: 'SORT', source: 'exit-item', authorized: true, correct: 4, attempted: 6 },
    { id: 'merge-cards', objective: 'MERGE', source: 'exit-item', authorized: true, correct: 3, attempted: 6 },
  ];
  const endpoints = items.map(item => {
    const objective = objectives.find(row => row.id === item.objective);
    const issues = [];
    if (objective.kind === 'engagement') issues.push('engagement-not-learning');
    if (!item.authorized) issues.push('unauthorized-source');
    if (objective.kind === 'learning' && !objective.taught) issues.push('untaught-objective');
    // Only permitted sources may contribute to item diagnostics or inference.
    if (item.authorized && item.cue) issues.push('unrelated-answer-cue');
    if (item.authorized && item.attempted > 0 && item.correct === item.attempted) issues.push('fixture-ceiling');
    return { id: item.id, objective: objective.id, issues, result: issues.length ? null : `${item.correct}/${item.attempted} correct on this task only` };
  });
  return { intervention, endpoints, scope: 'Observed synthetic task performance, not improvement, transfer, or a causal lesson effect.' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixture = createSubmissionFixture();
  const draft = { id: 'trial-1', version: fixture.instrument, sink: fixture.destination };
  const correction = { ...draft, answers: { format: 'paper' } };
  const submission = [fixture.submit({ ...draft, answers: {} }), fixture.submit(correction), fixture.submit(correction), fixture.submit(correction),
    fixture.submit({ ...correction, sink: 'denied-tray' })];
  console.log(JSON.stringify({ survey: reviewSurvey(), pilot: reviewPilot(), screener: reviewScreener(), conjoint: reviewConjoint(),
    submission, receipts: fixture.readSink(fixture.destination), deniedReceipts: fixture.readSink('denied-tray'),
    ranking: reviewRanking(), learning: reviewLearning() }, null, 2));
}
