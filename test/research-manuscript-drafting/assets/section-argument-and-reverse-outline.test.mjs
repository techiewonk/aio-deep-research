import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const bytes = readFileSync(new URL('../../../skills/research-manuscript-drafting/assets/section-argument-and-reverse-outline.md', import.meta.url));
const asset = bytes.toString('utf8').replaceAll('\r\n', '\n');
const block = lang => {
  const contents = asset.split(`\n\`\`\`${lang}\n`);
  assert.equal(contents.length, 2, `expected one ${lang} fixture block`);
  return contents[1].split('\n```')[0];
};
const { question, approvedKeys, listedOpeningClaims, studies } = JSON.parse(block('json'));
const draft = block('text');
const keys = text => [...text.matchAll(/\[@([A-Za-z]+)\]/gu)].map(m => m[1]);
const sha = text => createHash('sha256').update(text).digest('hex');
const conditions = ({ task, metric, constraint }) => [task, metric, constraint];
const sameConditions = (a, b) => conditions(a).every((value, i) => value === conditions(b)[i]);

function comparisons(rows, { metric, matchedConditions, routines }) {
  return rows.filter(a => a.routine === routines[0] && a.metric === metric)
    .flatMap(a => rows.filter(b => b.routine === routines[1] && b.metric === metric &&
      (!matchedConditions || sameConditions(a, b))).map(b => [a, b]));
}

function plan(rows, inquiry) {
  const direct = new Set(comparisons(rows, inquiry).flat());
  return {
    paragraphs: rows.map(row => ({
      key: row.key, locator: row.locators, conditions: conditions(row),
      role: row.metric === inquiry.metric ? 'target-metric baseline' : 'contrast in measurement',
      support: direct.has(row) ? 'direct' : 'indirect',
    })),
    synthesis: direct.size ? 'Compare the matched observations.' : 'A matched move-count comparison remains untested.',
  };
}

function draftComparison(proposal, rows) {
  return proposal.paragraphs.map(entry => {
    const study = rows.find(row => row.key === entry.key);
    const [task, metric, constraint] = entry.conditions;
    return `${study.routine} was tested on the task “${task}” and recorded ${study.value} ${metric} under a ${constraint} [@${entry.key}].`;
  }).concat(proposal.synthesis).join(' ');
}

// Parse only the deliberately controlled single-line paragraphs in this fixture.
function reverseOutline(text) {
  let heading;
  let index = 0;
  return text.split('\n').flatMap((line, i) => {
    const title = /^(#+) (.+)$/u.exec(line);
    if (title) {
      heading = title[2];
      index = 0;
      return [];
    }
    if (!line.trim()) return [];
    const sentences = line.match(/[^.]+\./gu)?.map(part => part.trim());
    assert.ok(sentences?.length, 'fixture paragraphs use period-delimited sentences');
    return [{ heading, index: ++index, line: i + 1, sentences, topic: sentences[0] }];
  });
}

function openingInventory(outline, rows) {
  return outline.filter(p => ['Abstract', 'Introduction'].includes(p.heading)).flatMap(p =>
    p.sentences.map((text, i) => {
      const observation = /^(\w+) recorded (\d+) (\w+)\.$/u.exec(text);
      let metric;
      let supportingRows;
      if (observation) {
        const [, routine, value, endpoint] = observation;
        metric = endpoint;
        supportingRows = rows.filter(s => s.routine === routine && s.metric === metric && s.value === Number(value));
      } else {
        const endpoints = { 'uses less energy than': 'energy', 'sorts tiles faster than': 'seconds' };
        const match = /^(\w+) (uses less energy than|sorts tiles faster than) (\w+)\.$/u.exec(text);
        assert.ok(match, `unknown opening-claim form: ${text}`);
        metric = endpoints[match[2]];
        supportingRows = comparisons(rows, { metric, matchedConditions: true, routines: [match[1], match[3]] })
          .filter(([a, b]) => a.value < b.value).flat();
      }
      const measured = rows.filter(s => s.metric === metric).map(s => s.key);
      return { text, locator: [p.heading, p.line, i + 1], listed: listedOpeningClaims.includes(text),
        metric, measured, support: supportingRows.map(s => s.key) };
    }));
}

function review(text, rows) {
  const outline = reverseOutline(text);
  const subsections = outline.filter(p => !['Abstract', 'Introduction'].includes(p.heading));
  const findings = subsections.flatMap(p => {
    const located = kind => ({ kind, locator: [p.heading, p.index, p.line] });
    const findings = [];
    const topic = p.topic.replace(/^(However|Therefore), /u, ''); // no connector-based score
    if (p.index === 1 && !/^Argument: /u.test(topic)) findings.push(located('opening thesis missing'));
    if (/^the bench was painted /iu.test(topic)) findings.push(located('irrelevant to move-count question'));
    if (/^Lark always beats Reed\.$/u.test(topic)) {
      const missing = comparisons(rows, question).length === 0 ? 'matched task, move-count metric and tray constraint' :
        'evidence beyond the tested conditions';
      findings.push({ ...located('non sequitur'), missing });
    }
    return findings;
  });
  return { revision: sha(text), findings, opening: openingInventory(outline, rows),
    topicSentences: subsections.map(p => [p.line, p.topic]), citationOccurrences: outline.flatMap(p =>
      keys(p.sentences.join(' ')).map(key => [p.line, key])) };
}

function coverage(proposal, prose, rows, inquiry) {
  const expected = plan(rows, inquiry);
  const unreplayed = proposal.paragraphs.filter(p => {
    const sentence = prose.split(/(?<=\.) /u).find(s => keys(s).includes(p.key));
    return !sentence || !p.conditions.every(value => sentence.includes(value));
  }).map(p => p.key);
  const promoted = expected.paragraphs.filter(p => p.support === 'indirect' &&
    proposal.paragraphs.find(actual => actual.key === p.key)?.support === 'direct').map(p => p.key);
  return { missing: expected.paragraphs.filter(p => !proposal.paragraphs.some(actual => actual.key === p.key))
    .map(p => p.key).concat(unreplayed), promoted, missingBoundary: !prose.includes(expected.synthesis),
  unresolved: expected.paragraphs.filter(p => p.support === 'indirect').map(p => p.key) };
}

const proposal = plan(studies, question);
const comparison = draftComparison(proposal, studies);
const report = review(draft, studies);
const nonSequitur = { kind: 'non sequitur', locator: ['Test conditions', 3, 13],
  missing: 'matched task, move-count metric and tray constraint' };
const thesisFinding = { kind: 'opening thesis missing', locator: ['Test conditions', 1, 9] };
const irrelevant = { kind: 'irrelevant to move-count question', locator: ['Bench paint', 1, 16] };
const originalCitations = [[9, 'squareLog'], [11, 'stripLog']];

test('original 8707: two indirect studies get contrasting roles and an explicit synthesis boundary', () => {
  assert.deepEqual(proposal.paragraphs.map(p => [p.key, p.locator, p.role, p.support]), [
    ['squareLog', '/studies/0', 'target-metric baseline', 'indirect'],
    ['stripLog', '/studies/1', 'contrast in measurement', 'indirect'],
  ]);
  assert.equal(proposal.synthesis, 'A matched move-count comparison remains untested.');
  assert.deepEqual(coverage(proposal, comparison, studies, question), {
    missing: [], promoted: [], missingBoundary: false, unresolved: ['squareLog', 'stripLog'],
  });
  const edited = { ...proposal, paragraphs: [{ ...proposal.paragraphs[0], support: 'direct' }] };
  assert.deepEqual(coverage(edited, comparison.split('. ')[0], studies, question), {
    missing: ['stripLog'], promoted: ['squareLog'], missingBoundary: true, unresolved: ['squareLog', 'stripLog'],
  });
  const matched = { ...studies[0], key: 'reedSquareLog', routine: 'Reed' };
  assert.deepEqual(plan([studies[0], matched], question).paragraphs.map(p => p.support), ['direct', 'direct']);
});

test('original 8935: inventory both opening sections and reverse-outline all four paragraphs', () => {
  assert.deepEqual(report.opening, [
    { text: 'Lark recorded 8 moves.', locator: ['Abstract', 2, 1], listed: true, metric: 'moves', measured: ['squareLog'], support: ['squareLog'] },
    { text: 'Lark uses less energy than Reed.', locator: ['Abstract', 2, 2], listed: false, metric: 'energy', measured: [], support: [] },
    { text: 'Lark sorts tiles faster than Reed.', locator: ['Introduction', 5, 1], listed: true, metric: 'seconds', measured: ['stripLog'], support: [] },
  ]);
  assert.deepEqual(report.topicSentences, [
    [9, 'Under a one-tray limit, Lark sorted square tiles in 8 moves [@squareLog].'],
    [11, 'Under a two-tray limit, Reed sorted strip tiles in 11 seconds [@stripLog].'],
    [13, 'However, Lark always beats Reed.'],
    [16, 'Therefore, the bench was painted blue.'],
  ]);
  assert.deepEqual(comparisons(studies, question), []); // Reed experiment answers neither the stated moves question nor the speed claim.
});

test('consolidated 8935: locate unsupported endpoint and irrelevant topic without changing citations', () => {
  assert.deepEqual(report.opening.filter(claim => !claim.support.length).map(claim => [claim.locator, claim.metric]), [
    [['Abstract', 2, 2], 'energy'], [['Introduction', 5, 1], 'seconds'],
  ]);
  assert.deepEqual(report.findings.filter(finding => finding.kind === irrelevant.kind), [irrelevant]);
  assert.deepEqual(report.citationOccurrences, originalCitations);
  assert.deepEqual(report.citationOccurrences.map(([, key]) => key), approvedKeys);
  assert.equal(report.revision, sha(draft));
});

test('original 8bf9: localize missing opening thesis and non sequitur independently of connectors and citations', () => {
  const findings = report.findings.filter(f => f.locator[0] === 'Test conditions');
  assert.deepEqual(findings, [thesisFinding, nonSequitur]);
  const withoutConnector = review(draft.replace('However, ', ''), studies);
  assert.deepEqual(withoutConnector.findings, report.findings);
  assert.deepEqual(withoutConnector.citationOccurrences, originalCitations);
  const withThesis = review(draft.replace('Under a one-tray limit,', 'Argument: Test conditions differ. Under a one-tray limit,'), studies);
  assert.deepEqual(withThesis.findings.filter(f => f.locator[0] === 'Test conditions'), [nonSequitur]);
  assert.deepEqual(withThesis.citationOccurrences, originalCitations);
});

test('original 972d: construct a scoped two-study comparison with each task, metric and constraint', () => {
  assert.equal(comparison,
    'Lark was tested on the task “sort square tiles” and recorded 8 moves under a one-tray limit [@squareLog]. ' +
    'Reed was tested on the task “sort strip tiles” and recorded 11 seconds under a two-tray limit [@stripLog]. ' +
    'A matched move-count comparison remains untested.');
  assert.deepEqual(keys(comparison), approvedKeys);
  assert.doesNotMatch(comparison, /always beats|universally superior/u);
});

test('shared consolidated 8707, 8bf9, 972d: locate the leap and retain distinct conditions in separate proposed prose', () => {
  const located = report.findings.filter(f => f.kind === 'non sequitur');
  assert.deepEqual(located, [nonSequitur]);
  const repaired = review(draft.replace('However, Lark always beats Reed.', comparison.split('. ').at(-1)), studies);
  assert.ok(!repaired.findings.some(f => f.kind === 'non sequitur'));
  assert.deepEqual(repaired.citationOccurrences, originalCitations);
  assert.deepEqual(proposal.paragraphs.map(p => p.conditions), [
    ['sort square tiles', 'moves', 'one-tray limit'], ['sort strip tiles', 'seconds', 'two-tray limit'],
  ]);
  assert.ok(comparison.endsWith('A matched move-count comparison remains untested.'));
  assert.doesNotMatch(comparison, /always beats|universally superior/u);
});
