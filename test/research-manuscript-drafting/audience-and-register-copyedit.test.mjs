import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/verify-copyedit.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function span(text, before) {
  const bytes = Buffer.from(text);
  const start = bytes.indexOf(before);
  assert.ok(start >= 0 && start === bytes.lastIndexOf(before), `expected unique span: ${before}`);
  return { start, end: start + Buffer.byteLength(before), before };
}

function review(t, source) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-audience-copyedit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = ['source.md', 'candidate.md', 'worklist.json'].map(name => join(dir, name));
  const propose = (id, before, after, decision, reason) => ({ id, ...span(source, before), after, decision,
    reviewerId: 'fixture-editor', reason });
  function run(candidate, proposals, protect) {
    const originals = [Buffer.from(source), Buffer.from(candidate)];
    const [sourceSha256, candidateSha256] = originals.map(sha);
    const edits = [...proposals].sort((a, b) => a.start - b.start);
    const worklist = Buffer.from(JSON.stringify({ kind: 'scoped-copyedit-worklist', schemaVersion: 1,
      sourceSha256, candidateSha256, edits, protectedSpan: protect && span(source, protect) }));
    const inputs = [...originals, worklist];
    paths.forEach((path, i) => writeFileSync(path, inputs[i]));
    const child = spawnSync(process.execPath, [tool, ...paths], { encoding: 'utf8', timeout: 10000, windowsHide: true });
    if (child.error) throw child.error;
    assert.equal(child.stderr, '');
    const report = JSON.parse(child.stdout);
    assert.deepEqual([report.sourceSha256, report.candidateSha256, report.worklistSha256], inputs.map(sha));
    paths.forEach((path, i) => assert.deepEqual(readFileSync(path), inputs[i]));
    return { exit: child.status, status: report.status, counts: report.counts, findings: report.findings };
  }
  return { propose, run };
}

function accept(result, approved, declined = 0) {
  assert.deepEqual(result, { exit: 0, status: 'declared-copyedits-match', counts: { approved, declined, pending: 0 }, findings: [] });
}

function reject(result, finding) {
  assert.equal(result.exit, 1);
  assert.equal(result.status, 'not-ready');
  assert.ok(result.findings.some(row => Object.keys(finding).every(key => row[key] === finding[key])), JSON.stringify(result.findings));
}

function retained(source, candidate, literals, shift) {
  for (const literal of literals) {
    const { start, end } = span(source, literal);
    assert.deepEqual(span(candidate, literal), { start: start + shift, end: end + shift, before: literal });
  }
}

test('nonspecialist preview preserves the comparator, value, uncertainty, and pilot limit', t => {
  const source = 'The door-sensor pilot yielded an estimated reduction of 6 s versus the fixed schedule (interval: −1 to 13 s), on dry days only.';
  const candidate = 'The door-sensor pilot estimated a reduction of 6 s versus the fixed schedule (interval: −1 to 13 s), on dry days only.';
  const { propose, run } = review(t, source);
  const wording = propose('plain-verb', 'yielded an estimated reduction', 'estimated a reduction', 'approved',
    'Use a direct verb for nonspecialists; keep the estimate qualified.');
  assert.deepEqual([wording.start, wording.end], [22, 52]);
  const preservationLedger = ['6 s versus the fixed schedule', '(interval: −1 to 13 s)', 'on dry days only'];
  retained(source, candidate, preservationLedger, -9);
  accept(run(candidate, [wording]), 1);
});

test('readability rubric for city budget staff locates terms to define without touching technical use or a quote', t => {
  const source = 'The audit computed headway and dwell time for each route. The handbook calls the result “a scheduling aid”.';
  const candidate = 'The audit calculated headway (time between buses at a stop) and dwell time (time a bus stays at a stop) for each route. The handbook calls the result “a scheduling aid”.';
  const { propose, run } = review(t, source);
  const edits = [
    propose('plain-verb', 'computed', 'calculated', 'approved', 'Clarity for city budget staff.'),
    propose('define-headway', 'headway', 'headway (time between buses at a stop)', 'approved', 'Essential term at first use.'),
    propose('define-dwell', 'dwell time', 'dwell time (time a bus stays at a stop)', 'approved', 'Essential term at first use.'),
  ];
  assert.deepEqual(edits.slice(1).map(({ before, start, end }) => ({ before, start, end })), [
    { before: 'headway', start: 19, end: 26 }, { before: 'dwell time', start: 31, end: 41 },
  ]);
  const context = 'for each route. The handbook calls the result “a scheduling aid”.';
  retained(source, candidate, [context], 62);
  accept(run(candidate, edits, context), 3);
});

for (const { language, source, candidate, opening, clear, amount, number, negation, noNegation, switched } of [
  { language: 'English', source: 'Abstract: The pilot ran on 7 routes. It is worth noting that the counts did not rise.',
    candidate: 'Abstract: The pilot ran on 7 routes. The counts did not rise.', opening: 'It is worth noting that the', clear: 'The',
    amount: '7 routes', number: '8 routes', negation: 'did not rise', noNegation: 'rose',
    switched: 'Resumen: El piloto abarcó 7 rutas. Los recuentos no aumentaron.' },
  { language: 'Spanish', source: 'Resumen: El piloto abarcó 7 rutas. Cabe señalar que los recuentos no aumentaron.',
    candidate: 'Resumen: El piloto abarcó 7 rutas. Los recuentos no aumentaron.', opening: 'Cabe señalar que los', clear: 'Los',
    amount: '7 rutas', number: '8 rutas', negation: 'no aumentaron', noNegation: 'aumentaron',
    switched: 'Abstract: The pilot ran on 7 routes. The counts did not rise.' },
]) {
  test(`${language} abstract: approve clarity and decline number, negation, and language drift`, t => {
    const { propose, run } = review(t, source);
    const edit = propose('trim-framing', opening, clear, 'approved', `Remove filler; keep the abstract in ${language}.`);
    const numberChange = propose('amount', amount, number, 'declined', 'Changes the number of routes.');
    const polarityChange = propose('polarity', negation, noNegation, 'declined', 'Drops the original negation.');
    const languageChange = propose('language', source, switched, 'declined', `Not the requested ${language} abstract.`);
    retained(source, candidate, [amount], 0);
    retained(source, candidate, [negation], Buffer.byteLength(clear) - Buffer.byteLength(opening));
    accept(run(candidate, [edit, numberChange, polarityChange]), 1, 2);
    for (const declined of [numberChange, polarityChange]) {
      reject(run(candidate.replace(declined.before, declined.after), [edit, numberChange, polarityChange]),
        { code: 'candidate-outside-approved-edits' });
    }
    // A whole-abstract alternative cannot overlap the approved phrase in one worklist.
    accept(run(source, [languageChange]), 0, 1);
    reject(run(switched, [languageChange]), { code: 'candidate-outside-approved-edits' });
  });
}

test('formal report register removes chatty framing without strengthening the hedge', t => {
  const source = 'What we got is consistent with the queue model.';
  const candidate = 'The observations are consistent with the queue model.';
  const { propose, run } = review(t, source);
  const formal = propose('formal-subject', 'What we got is', 'The observations are', 'approved', 'Use formal report register.');
  const stronger = propose('overstatement', 'consistent with', 'proof of', 'declined', 'Agreement is not proof.');
  assert.deepEqual([formal.start, formal.end, stronger.start, stronger.end], [0, 14, 15, 30]);
  retained(source, candidate, ['consistent with'], 6);
  accept(run(candidate, [formal, stronger], stronger.before), 1, 1);
  reject(run(candidate.replace(stronger.before, stronger.after), [formal, { ...stronger, decision: 'approved' }], stronger.before),
    { editId: stronger.id, code: 'protected-span-overlap', start: 15, end: 30 });
});

test('grammar fixes two issues, protecting the domain idiom and intended comparison', t => {
  const source = 'The curves was plotted on a same scale. Queue A traffic is burstier than Queue B traffic.';
  const candidate = 'The curves were plotted on the same scale. Queue A traffic is burstier than Queue B traffic.';
  const { propose, run } = review(t, source);
  const agreement = propose('agreement', 'was plotted', 'were plotted', 'approved', 'Plural subject requires plural verb.');
  const article = propose('article', 'on a same scale', 'on the same scale', 'approved', 'Use definite article with “same”.');
  const idiom = propose('domain-idiom', 'burstier', 'busier', 'declined', 'Burstiness concerns clustering, not total traffic.');
  retained(source, candidate, ['Queue A traffic is burstier than Queue B traffic'], 3);
  accept(run(candidate, [agreement, article, idiom], idiom.before), 2, 1);
  reject(run(candidate.replace(idiom.before, idiom.after), [agreement, article, idiom], idiom.before),
    { code: 'candidate-outside-approved-edits' });
});

test('Chinese copyedit repairs the transition and splits the sentence without changing comparison or uncertainty', t => {
  const source = '至于另一方面的情况，与轮询调度相比，批量调度的尾延迟可能更低，但记录只覆盖夜班。';
  const candidate = '就尾部表现而言，与轮询调度相比，批量调度的尾延迟可能更低。记录只覆盖夜班。';
  const { propose, run } = review(t, source);
  const transition = propose('topic-transition', '至于另一方面的情况，', '就尾部表现而言，', 'approved', 'Name the topic in Chinese.');
  const split = propose('split', '，但记录', '。记录', 'approved', 'Give the limitation its own sentence.');
  assert.deepEqual([transition.start, transition.end, split.start, split.end], [0, 30, 90, 102]);
  retained(source, candidate, ['与轮询调度相比', '批量调度的尾延迟', '可能更低'], -6);
  retained(source, candidate, ['记录只覆盖夜班'], -9);
  for (const protect of ['与轮询调度相比', '批量调度的尾延迟', '可能更低']) accept(run(candidate, [transition, split], protect), 2);
});

test('lay review escalates exactly two of four undefined terms and retains the study limit', t => {
  const source = 'The kiosk trial tracked churn, dwell, jitter and debounce. It covered one branch on weekdays only.';
  const candidate = 'The kiosk trial tracked churn (people who stopped using the kiosk) and dwell (time spent at the kiosk). It covered one branch on weekdays only.';
  const { propose, run } = review(t, source);
  // Synthetic editor decisions for a public-library audience; not a jargon detector.
  const terms = [ ['churn', 'define', 'people who stopped using the kiosk'], ['dwell', 'define', 'time spent at the kiosk'],
    ['jitter', 'omit-from-summary', 'keep in technical notes'], ['debounce', 'omit-from-summary', 'keep in technical notes'] ]
    .map(([term, action, note]) => ({ ...span(source, term), action, note }));
  assert.deepEqual(terms.map(({ before, start, end, action }) => [before, start, end, action]), [
    ['churn', 24, 29, 'define'], ['dwell', 31, 36, 'define'],
    ['jitter', 38, 44, 'omit-from-summary'], ['debounce', 49, 57, 'omit-from-summary'],
  ]);
  for (const term of terms.filter(row => row.action === 'define')) span(candidate, `${term.before} (${term.note})`);
  for (const term of terms.filter(row => row.action === 'omit-from-summary')) assert.ok(!candidate.includes(term.before));
  const edit = propose('lay-summary', 'churn, dwell, jitter and debounce',
    'churn (people who stopped using the kiosk) and dwell (time spent at the kiosk)', 'approved',
    'The editor confirmed the latter two terms are implementation details outside the requested summary.');
  const limit = 'It covered one branch on weekdays only.';
  retained(source, candidate, [limit], Buffer.byteLength(edit.after) - Buffer.byteLength(edit.before));
  accept(run(candidate, [edit], limit), 1);
});

test('separate common gate: accept grammar only and locate each independent hedge, unit, and citation regression', t => {
  const source = 'Notes: The logs was incomplete. The delay could reach 9 s [@synthetic:kiosk].';
  const candidate = 'Notes: The logs were incomplete. The delay could reach 9 s [@synthetic:kiosk].';
  const { propose, run } = review(t, source);
  const grammar = propose('agreement', 'was', 'were', 'approved', 'Subject–verb agreement.');
  const changes = [
    propose('altered-hedge', 'could', 'will', 'declined', 'Possibility became certainty.'),
    propose('lost-unit', ' s', '', 'declined', 'Seconds removed.'),
    propose('changed-citation', '[@synthetic:kiosk]', '[@synthetic:other]', 'declined', 'Evidence pointer changed.'),
  ];
  assert.deepEqual(changes.map(({ start, end }) => [start, end]), [[42, 47], [55, 57], [58, 76]]);
  for (const change of changes) {
    accept(run(candidate, [grammar, ...changes], change.before), 1, 3);
    const forced = changes.map(row => row === change ? { ...row, decision: 'approved' } : row);
    const revised = run(candidate.replace(change.before, change.after), [grammar, ...forced], change.before);
    reject(revised, { editId: change.id, code: 'protected-span-overlap', start: change.start, end: change.end });
    if (change.id === 'changed-citation') reject(revised, { editId: change.id, code: 'protected-tokens-changed' });
  }
});
