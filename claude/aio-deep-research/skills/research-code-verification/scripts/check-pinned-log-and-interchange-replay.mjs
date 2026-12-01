import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const lf = '\n';

function readPage(pins, supplied, cursor, pattern) {
  const { run, offset, digest } = cursor;
  const bytes = supplied.get(run);
  if (!bytes || pins.get(run) !== digest || sha(bytes) !== digest) {
    return { status: 'rejected-stale-or-unpinned', run, match: null, next: null };
  }
  let start = 0;
  // These pinned UTF-8 fixtures end in LF; drop only the terminal split element.
  const lines = bytes.toString('utf8').split(lf).slice(0, -1).map(text => {
    const row = { offset: start, text };
    start += Buffer.byteLength(text + lf);
    return row;
  });
  if (offset === bytes.length) return { status: 'end', run, match: null, next: null };
  const from = lines.findIndex(row => row.offset === offset);
  if (from === -1) return { status: 'invalid-offset', run, match: null, next: null };
  const i = lines.findIndex((row, index) => index >= from && pattern.test(row.text));
  return i === -1 ? { status: 'not-found', run, match: null, next: null }
    : { status: 'matched', run, match: { line: i + 1, ...lines[i] },
      context: lines.slice(Math.max(from, i - 1), i + 2).map(row => row.text),
      next: { run, digest, offset: lines[i + 1]?.offset ?? bytes.length } };
}

function logReplay() {
  const supplied = new Map([
    ['desk-A', Buffer.from('Run A\nWARNING decoy\nCONTINUE unrelated\n')],
    ['desk-B', Buffer.from('Run B – entrée\nWARNING export pending\nNOTE recap\nCONTINUE export\n')],
  ]);
  const pins = new Map([...supplied].map(([run, bytes]) => [run, sha(bytes)]));
  const cursor = { run: 'desk-B', digest: pins.get('desk-B'), offset: 0 };
  const warning = readPage(pins, supplied, cursor, /^WARNING /u);
  const continuation = readPage(pins, supplied, warning.next, /^CONTINUE /u);
  const changed = new Map(supplied).set('desk-B', Buffer.from(supplied.get('desk-B').toString().replace('recap', 'reCAP')));
  return { warning, continuation, stale: readPage(pins, changed, warning.next, /^CONTINUE /u),
    invalidOffset: readPage(pins, supplied, { ...cursor, offset: 1 }, /^WARNING /u),
    scope: 'fictional log evidence only' };
}

function redactedPreview(raw) {
  const marker = 'DUMMY_SECRET=EXAMPLE-ONLY';
  // Make controls visible, including escape, backspace, bidi controls, and line separators.
  const preview = raw.replaceAll(marker, '[REDACTED]').replace(/[\p{C}\p{Zl}\p{Zp}]/gu,
    char => char === lf ? lf : `[U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}]`);
  return { preview, review: 'manual review required; only the known dummy marker is masked', clipboard: 'not accessed' };
}

function reconcileCounts() {
  const minutes = [2, 5, 8];
  const before = { revision: 'bins-v1', locator: 'fixture:rule/lt5', count: minutes.filter(x => x < 5).length };
  const after = { revision: 'bins-v2', locator: 'fixture:rule/lte5', count: minutes.filter(x => x <= 5).length };
  return { inputSha256: sha(JSON.stringify(minutes)), metric: 'short queue waits', before, after,
    delta: after.count - before.count, boundary: 5,
    helper: { locator: 'fixture:untracked/summary-helper', current: 3, prior: null,
      delta: null, status: 'unknown-no-comparable-prior-output' } };
}

function compareMatrix(expected, actual) {
  const shape = ({ cells }) => [cells.length, cells[0].length];
  const missing = matrix => matrix.cells.flatMap((row, r) => row.flatMap((value, c) => value === matrix.sentinel ? [[r, c]] : []));
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const checks = { shape: equal(shape(expected), shape(actual)), axes: equal(expected.axes, actual.axes),
    missing: equal(missing(expected), missing(actual)) && expected.sentinel === actual.sentinel,
    positionedValues: equal(expected.cells, actual.cells) };
  return { dimensions: shape(actual), missingAt: missing(actual), checks, passed: Object.values(checks).every(Boolean) };
}

function matrixReplay() {
  const expected = { axes: ['classroom', 'week'], sentinel: 'NA', cells: [[1, 'NA', 0], [4, 5, 6]] };
  const roundTrip = JSON.parse(JSON.stringify(expected));
  const transposed = { ...roundTrip, axes: [...roundTrip.axes].reverse(),
    cells: roundTrip.cells[0].map((_, c) => roundTrip.cells.map(row => row[c])) };
  return { roundTrip: compareMatrix(expected, roundTrip), transposed: compareMatrix(expected, transposed) };
}

// Four fictional plant labels on an unrooted classroom tree; no sequences or native format.
function compareQuartet(reference, actual) {
  const describe = tree => {
    const sideKey = pairs => pairs.map(([tip]) => tip).sort().join(',');
    return { tips: tree.sides.flat().map(([tip]) => tip).sort().join(','),
      split: tree.sides.map(sideKey).sort().join('|'),
      lengths: [...tree.sides.flat().map(([tip, length]) => [`tip:${tip}`, length]),
        [`split:${tree.sides.map(sideKey).sort().join('|')}`, tree.inner]] };
  };
  const [a, b] = [reference, actual].map(describe);
  const right = new Map(b.lengths);
  return { sameTips: a.tips === b.tips, sameSplit: a.split === b.split,
    lengthChangesOnSharedEdges: a.lengths.flatMap(([edge, before]) => right.has(edge) && right.get(edge) !== before
      ? [{ edge, before, after: right.get(edge) }] : []) };
}

function treeReplay() {
  const reference = { sides: [[['Asterlet', 1], ['Birchlet', 2]], [['Cloverlet', 3], ['Daisylet', 4]]], inner: 5 };
  const replay = tree => JSON.parse(JSON.stringify(tree));
  const length = replay(reference);
  length.inner = 6;
  const split = replay(reference);
  [split.sides[0][1], split.sides[1][0]] = [split.sides[1][0], split.sides[0][1]];
  return { roundTrip: compareQuartet(reference, replay(reference)), changedLength: compareQuartet(reference, length),
    changedSplit: compareQuartet(reference, split) };
}

function compatibility(code, schema, supported) {
  const compatible = supported.some(([c, s]) => c === code && s === schema);
  return { code, schema, check: 'declared-compatible-pair', compatible,
    decision: compatible ? 'eligible-for-next-check' : 'hold-pair', publication: 'not-attempted' };
}

function partitionCheck(headers, halves) {
  const mismatched = headers[0].units !== headers[1].units || headers[0].sampling !== headers[1].sampling;
  const otherHalf = new Set(halves[1]);
  const overlap = [...new Set(halves[0].filter(id => otherHalf.has(id)))];
  return { recordedFixtureReceipt: 'success', headerSampling: { headers, matches: !mismatched },
    sharedParticleIds: overlap, accepted: !mismatched && overlap.length === 0 };
}

function assumptionsReplay() {
  const ledger = { revision: 'spec-1', dated: '2000-01-01', ties: 'retain', uncertainty: 'clustered', clusterBy: 'classroom' };
  const runner = { revision: 'runner-2', ties: 'first', uncertainty: 'unclustered', clusterBy: null };
  const scores = [{ id: 'item-A', score: 8 }, { id: 'item-B', score: 8 }, { id: 'item-C', score: 6 }];
  const highest = Math.max(...scores.map(row => row.score));
  const expected = scores.filter(row => row.score === highest).map(row => row.id);
  const observed = runner.ties === 'retain' ? expected : expected.slice(0, 1);
  const diagnostic = { revision: 'runner-2', mode: 'unclustered', clusterBy: null };
  const configured = [runner.uncertainty, runner.clusterBy];
  const observedMode = [diagnostic.mode, diagnostic.clusterBy];
  const expectedMode = [ledger.uncertainty, ledger.clusterBy];
  const diagnosticMatchesConfig = diagnostic.revision === runner.revision
    && configured.every((value, i) => value === observedMode[i]);
  const uncertaintyMatches = diagnosticMatchesConfig && expectedMode.every((value, i) => value === observedMode[i]);
  return { specRevision: ledger.revision, frozenDate: ledger.dated, runnerRevision: runner.revision,
    ties: { specification: 'fixture:spec/ties', implementation: 'fixture:runner/ties', expected, observed,
      missing: expected.filter(id => !observed.includes(id)), status: expected.length === observed.length ? 'match' : 'discrepant' },
    uncertainty: { specification: 'fixture:spec/uncertainty', implementation: 'fixture:runner/estimator',
      diagnosticLocator: 'fixture:result/variance-mode', diagnosticRevision: diagnostic.revision,
      configured, diagnosticMatchesConfig, expected: expectedMode, observed: observedMode, status: uncertaintyMatches ? 'match' : 'discrepant',
      inference: uncertaintyMatches ? 'requires-separate-check' : 'withheld' } };
}

export function replay() {
  const supported = [['code-v1', 'schema-v1'], ['code-v2', 'schema-v2']];
  const headers = [{ sampling: 2, units: 'grid-unit/cell' }, { sampling: 3, units: 'grid-unit/cell' }];
  return { log: logReplay(), diagnostic: redactedPreview('Stage \x1b[31mWARN\x1b[0m\nDUMMY_SECRET=EXAMPLE-ONLY\x08‮'),
    counts: reconcileCounts(), matrix: matrixReplay(), tree: treeReplay(),
    coupled: { good: compatibility('code-v2', 'schema-v2', supported), mixed: compatibility('code-v2', 'schema-v1', supported) },
    partition: { mixed: partitionCheck(headers, [['p1', 'p2'], ['p2', 'p3']]),
      clean: partitionCheck([headers[0], headers[0]], [['p1', 'p2'], ['p3', 'p4']]) }, assumptions: assumptionsReplay() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) {
    console.error('This replay accepts no arguments.');
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify(replay(), null, 2));
  }
}
