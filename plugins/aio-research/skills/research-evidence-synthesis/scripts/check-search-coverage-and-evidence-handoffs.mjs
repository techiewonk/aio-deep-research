import { surveyWorksheet } from './check-theme-worksheet-and-interaction-snapshot.mjs';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const text = x => typeof x === 'string' && x.trim().length > 0;
const pin = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const anchor = row => row && text(row.sourceId) && pin(row.sourceSha256) && text(row.locator);
function index(rows) {
  const map = new Map(rows.map(row => [row.id, row]));
  check(map.size === rows.length && rows.every(row => text(row.id)), 'Duplicate or missing ID');
  return map;
}
function get(map, id) {
  check(map.has(id), `Unknown reference: ${id}`);
  return map.get(id);
}

export function coverageMatrix({ populations, endpoints, cells, studies }) {
  index(studies);
  check(new Set(populations).size === populations.length && new Set(endpoints).size === endpoints.length &&
    populations.every(text) && endpoints.every(text), 'Invalid coverage axes');
  const key = ({ population, endpoint }) => JSON.stringify([population, endpoint]);
  const keyed = new Map(cells.map(cell => [key(cell), cell]));
  check(keyed.size === cells.length && cells.length === populations.length * endpoints.length, 'Invalid coverage grid');
  check(studies.every(row => anchor(row) && keyed.has(key(row)) && ['comparable', 'incomparable'].includes(row.fit)), 'Invalid study row');
  const rows = populations.flatMap(population => endpoints.map(endpoint => {
    const cell = get(keyed, key({ population, endpoint }));
    const matches = studies.filter(row => key(row) === key(cell));
    const { scope, plan, reason } = cell;
    check(['eligible', 'out-of-scope'].includes(scope), 'Invalid scope');
    const attempts = index(plan);
    check(plan.every(row => ['completed', 'failed', 'unrun'].includes(row.status)), 'Invalid attempt status');
    if (scope === 'out-of-scope') check(text(reason) && !attempts.size && !matches.length, 'Invalid exclusion');
    else check(attempts.size, 'Missing search plan');
    check(!matches.length || plan.some(row => row.status === 'completed'), 'Study without completed retrieval');
    const state = scope === 'out-of-scope' ? scope : matches.some(row => row.fit === 'comparable') ? 'covered' :
      matches.length ? 'incomparable' : plan.every(row => row.status === 'completed') ? 'unsupported' :
      plan.every(row => row.status === 'unrun') ? 'unsearched' : 'incomplete';
    return { ...cell, studies: matches, state };
  }));
  return { rows, gapLeads: rows.filter(row => row.state === 'unsupported') };
}

export function compareContributions(left, right) {
  const fields = ['metric', 'definition', 'unit', 'cohort', 'dataset', 'split', 'value', 'externalValidation'];
  check(text(left.id) && text(right.id) && left.id !== right.id, 'Contribution IDs must differ');
  for (const record of [left, right]) {
    check(fields.every(field => anchor(record.fields[field])), 'Missing field provenance');
    check(fields.slice(0, 6).every(field => text(record.fields[field].value)) && Number.isFinite(record.fields.value.value), 'Invalid metric metadata');
    const external = record.fields.externalValidation.value;
    check(external === null || (anchor(external) && text(external.dataset) && external.dataset !== record.fields.dataset.value), 'Invalid external validation reference');
  }
  const equal = field => left.fields[field].value === right.fields[field].value;
  const externalValidation = [left, right].map(record => ({ id: record.id,
    status: record.fields.externalValidation.value === null ? 'not-demonstrated' : 'documented-in-input' }));
  const reasons = ['metric', 'definition', 'unit', 'cohort'].filter(field => !equal(field));
  const sharedDataset = equal('dataset');
  const sharedSplit = sharedDataset && equal('split');
  if (sharedDataset) reasons.push(sharedSplit ? 'shared-dataset-split' : 'shared-dataset');
  if (externalValidation[0].status !== externalValidation[1].status) reasons.push('uneven-external-validation');
  return { records: [left, right], sharedSplit, externalValidation, reasons,
    ranking: reasons.length ? 'withheld' : 'not-assessed', pooling: reasons.length ? 'blocked' : 'not-assessed' };
}

export function sourceRevisionImpact(before, after, answers) {
  check(text(before.id) && text(after.id) && before.id !== after.id, 'Distinct export IDs required');
  const old = index(before.records), current = index(after.records);
  check([...old.values(), ...current.values()].every(row => pin(row.sha256)), 'Invalid source pin');
  const changes = [...old.values()].flatMap(row => {
    const next = current.get(row.id);
    if (!next) return [{ id: row.id, kind: 'removed', before: row.sha256, after: null }];
    return next.sha256 === row.sha256 ? [] : [{ id: row.id, kind: 'replaced', before: row.sha256, after: next.sha256 }];
  });
  for (const row of current.values()) if (!old.has(row.id)) changes.push({ id: row.id, kind: 'added', before: null, after: row.sha256 });
  index(answers);
  return { before: before.id, after: after.id, changes, answers: answers.map(answer => {
    check(answer.exportId === before.id && answer.dependencies.length &&
      answer.dependencies.every(ref => get(old, ref.id).sha256 === ref.sha256), 'Answer not anchored to prior export');
    const stale = answer.dependencies.flatMap(ref => changes.filter(change => change.id === ref.id && change.before === ref.sha256));
    return { ...answer, stale, status: stale.length ? 'reopen' : 'unchanged' };
  }) };
}

export function reviewDecisionBrief(brief, allowedPassages, cap) {
  const passages = index(allowedPassages);
  check(allowedPassages.every(row => anchor(row) && text(row.caveat)), 'Invalid brief evidence');
  check(Number.isSafeInteger(cap) && cap > 0 && text(brief.request) && text(brief.owner) && brief.approval === null, 'Invalid pending brief');
  const bullets = brief.bullets.map(bullet => {
    check(text(bullet.option) && text(bullet.tradeoff), 'Missing option or trade-off');
    const passage = passages.get(bullet.pointer);
    return { ...bullet, passage: passage ?? null, issue: passage ? null : 'invalid-pointer' };
  });
  return { request: brief.request, owner: brief.owner, approval: null, overCap: bullets.length > cap, bullets };
}

export function frontierGate(question, channels) {
  check(text(question), 'Missing frontier question');
  const rows = index(channels);
  const blockers = ['survey', 'deep-reading', 'implementation'].filter(id => {
    const row = rows.get(id);
    return row?.status !== 'checked' || !anchor(row) || (id === 'implementation' && !text(row.revision));
  });
  return { question, channels, blockers, ecosystemSynthesis: blockers.length ? 'held' : 'coverage-checklist-met' };
}

export function groundedAnswers(questions, passages) {
  const records = index(passages);
  index(questions);
  check(passages.every(row => anchor(row) && text(row.excerpt) && ['method', 'support', 'contrary'].includes(row.role)), 'Invalid passage');
  return questions.map(question => {
    const citations = question.passageIds.map(id => get(records, id));
    check(citations.every(row => row.questionId === question.id), 'Passage belongs to another question');
    const roles = new Set(citations.map(row => row.role));
    const status = roles.has('method') && roles.size === 1 ? 'located-method' :
      roles.has('support') && roles.has('contrary') ? 'bounded-conflict' : 'unresolved';
    const answer = status === 'located-method' ? citations.map(row => row.excerpt).join(' ') :
      status === 'bounded-conflict' ? 'The held passages disagree; they do not establish a single direction.' :
      'The supplied passages do not resolve this question.';
    return { id: question.id, status, answer, citations, unresolved: [...question.missing] };
  });
}

export function heterogeneityLedger(studies, plan) {
  index(studies);
  check(studies.length && studies.every(row => anchor(row) && Number.isFinite(row.effect) && text(row.design) && text(row.moderator)), 'Invalid study rows');
  check(Number.isFinite(plan.center) && Number.isFinite(plan.outlierDistance) && plan.outlierDistance > 0 &&
    Number.isSafeInteger(plan.minimumStudies) && plan.minimumStudies > 0, 'Invalid diagnostic plan');
  const outliers = studies.filter(row => Math.abs(row.effect - plan.center) >= plan.outlierDistance);
  const levels = new Set(studies.map(row => row.moderator));
  const designs = new Set(studies.map(row => row.design));
  const confounded = levels.size > 1 && designs.size > 1 && [...designs].every(design =>
    new Set(studies.filter(row => row.design === design).map(row => row.moderator)).size === 1);
  const reasons = [...(studies.length < plan.minimumStudies ? ['sparse'] : []),
    ...(levels.size < 2 ? ['no-moderator-variation'] : []), ...(confounded ? ['design-confounded-moderator'] : [])];
  return { outliers, moderator: { confounded, records: studies }, reasons,
    metaRegression: reasons.length ? 'not-justified' : 'not-assessed' };
}

export function themeSurvey(input, taxonomy) {
  const report = surveyWorksheet(input);
  const passages = index(input.passages);
  const anchors = taxonomy.map(row => {
    const section = report.sections.find(section => section.id === row.sectionId);
    const passage = get(passages, row.passageId);
    check(text(row.reason) && section?.citations.includes(passage), 'Unattributed taxonomy anchor');
    return { ...row, passage };
  });
  const linkedSearches = report.searches.map(row => {
    if (row.status !== 'unrun') return { ...row, unavailable: row.status === 'failed' };
    const theme = report.sections.find(section => section.followUpId === row.id && section.coverage === 'thin');
    check(theme, 'Follow-up lacks a triggering coverage gap');
    return { ...row, unavailable: false, trigger: { kind: 'thin-theme', sectionId: theme.id } };
  });
  return { ...report, searches: linkedSearches, anchors, gapScope: 'searched-coverage-only' };
}
