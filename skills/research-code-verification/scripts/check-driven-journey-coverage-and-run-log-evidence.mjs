import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => JSON.stringify(value);
const checkerSha256 = sha(readFileSync(new URL(import.meta.url)));
const build = enters => ({ fixture: 'fictional-note-import', enters });
const identity = (candidate, runtime = 'node-fixture') => ({ buildSha256: sha(encode(candidate)), runtime });
const decl = (id, runtime = 'node-fixture') => ({ id, runtime });
const record = (id, candidate, details, runtime) => ({ id, ...identity(candidate, runtime), ...details });
const text = value => typeof value === 'string' && value.trim().length > 0;

// A synthetic Node event path, not a native TUI or an operator observation.
function drive(candidate) {
  const input = new EventEmitter();
  let notes = 0;
  const importNote = () => { notes += 1; };
  importNote();
  const state = { scope: 'direct-state', expected: 1, observed: notes };
  input.on('key', key => {
    if (key === 'Reset') notes = 0;
    if (key === 'Enter' && candidate.enters) importNote();
  });
  input.emit('key', 'Reset');
  const reset = { action: 'Reset', before: state.observed, assertion: { expected: 0, observed: notes } };
  const before = notes;
  input.emit('key', 'Enter');
  return { state: { ...state, status: state.observed === state.expected ? 'passed' : 'failed' }, reset,
    journey: { action: 'Enter', before, assertion: { expected: 1, observed: notes } } };
}

function driveRecovery(candidate) {
  const input = new EventEmitter();
  const imported = [];
  let note = '';
  input.on('key', key => {
    if (key === 'Enter' && candidate.enters && note) imported.push(note);
  });
  input.emit('key', 'Enter'); // The empty note must not be imported.
  const before = imported.length;
  note = 'Fictional observation';
  input.emit('key', 'Enter');
  return { action: 'Enter after correcting empty note', before, assertion: { expected: 1, observed: imported.length } };
}

function coverage(candidate, declarations, receipts) {
  const ids = new Set(declarations.map(item => item.id));
  if (!ids.size || ids.size !== declarations.length || receipts.some(item => !ids.has(item.id))) {
    throw new Error('Declarations must be nonempty and unique; receipts must name a declared journey');
  }
  const { buildSha256 } = identity(candidate);
  const rows = declarations.map(({ id, runtime }) => {
    const matching = receipts.filter(item => item.id === id);
    const exact = matching.filter(item => item.buildSha256 === buildSha256 && item.runtime === runtime);
    const ignored = matching.filter(item => !exact.includes(item)).map(item => ({
      buildSha256: item.buildSha256, runtime: item.runtime,
      reason: item.buildSha256 !== buildSha256 ? 'stale-build' : 'wrong-runtime',
    }));
    const row = { id, buildSha256, runtime, ignored };
    if (exact.length > 1) return { ...row, status: 'unverified', reason: 'ambiguous-receipts' };
    if (!exact.length) return { ...row, status: 'not-run', reason: 'no-current-receipt' };
    const receipt = exact[0];
    if (receipt.status === 'unsupported' || receipt.status === 'not-run') {
      return text(receipt.reason)
        ? { ...row, status: receipt.status, reason: receipt.reason, blockedStep: receipt.blockedStep ?? null }
        : { ...row, status: 'unverified', reason: 'missing-disposition-reason', disposition: receipt.status };
    }
    const { action, assertion } = receipt;
    if (!text(action) || !Number.isSafeInteger(assertion?.expected) || !Number.isSafeInteger(assertion?.observed)) {
      return { ...row, status: 'unverified', reason: 'missing-observed-assertion', screenshot: receipt.screenshot ?? null };
    }
    return { ...row, action, before: receipt.before, assertion, status: assertion.expected === assertion.observed ? 'passed' : 'failed' };
  });
  return { buildSha256, complete: rows.every(row => row.status === 'passed'), rows };
}

function journeys(candidate, declarations, receipts) {
  const inputSha256 = sha(encode({ candidate, declarations, receipts }));
  return { inputSha256, ...coverage(candidate, declarations, receipts) };
}

function matrix(candidate) {
  const { journey, reset } = drive(candidate);
  return journeys(candidate, ['reset', 'enter', 'native', 'absent', 'old', 'other-runtime'].map(id =>
    decl(id, id === 'native' ? 'native-host' : undefined)), [
    record('old', build(true), drive(build(true)).journey),
    record('native', candidate, { status: 'unsupported', reason: 'Native host not exercised' }, 'native-host'),
    record('enter', candidate, journey), record('reset', candidate, reset),
    record('other-runtime', candidate, reset, 'other-fixture'),
  ]);
}

function keyboardImport(candidate) {
  const input = new EventEmitter();
  let focus = 'source';
  let notes = 0;
  input.on('key', key => {
    if (key === 'Tab') focus = 'import';
    if (key === 'Enter' && focus === 'import' && candidate.enters) notes += 1;
  });
  const before = notes;
  input.emit('key', 'Tab');
  input.emit('key', 'Enter');
  return { action: 'Tab → Enter', before, assertion: { expected: 1, observed: notes } };
}

// Walk only the tiny fixture grammar: a named local import followed by an
// exported one-call wrapper, ending at the exported metric implementation.
function readingPath(files) {
  const sourceSha256 = Object.fromEntries(Object.keys(files).sort().map(file => [file, sha(files[file])]));
  const revisionSha256 = sha(encode(sourceSha256));
  const path = [];
  const unresolved = [];
  const seen = new Set();
  let file = 'run.mjs';
  let symbol = 'run';
  for (;;) {
    if (!Object.hasOwn(files, file) || seen.has(file)) throw new Error('Missing or cyclic synthetic source');
    seen.add(file);
    const lines = files[file].split('\n');
    lines.forEach((line, i) => {
      const dynamic = /^export const optional = \(name\) => import\(name\);$/u;
      if (dynamic.test(line)) unresolved.push({ file, line: i + 1, expression: 'import(name)', status: 'unresolved' });
    });
    const terminal = 'export function metric(x) { return x + 1; }';
    if (symbol === 'metric' && lines.includes(terminal)) {
      path.push({ file, symbol, line: lines.indexOf(terminal) + 1, sourceSha256: sourceSha256[file] });
      return { revisionSha256, path, unresolved };
    }
    const wrapper = new RegExp(`^export const ${symbol} = \\(x\\) => ([a-z]+)\\(x\\);$`, 'u');
    const calls = lines.flatMap((line, i) => line.match(wrapper) ? [{ next: line.match(wrapper)[1], line: i + 1 }] : []);
    if (calls.length !== 1) throw new Error('Synthetic wrapper not uniquely located');
    const imports = lines.flatMap(line => {
      const match = line.match(/^import \{ ([a-z]+) \} from '\.\/([a-z]+\.mjs)';$/u);
      return match?.[1] === calls[0].next ? [match[2]] : [];
    });
    if (imports.length !== 1) throw new Error('Synthetic import not uniquely resolved');
    path.push({ file, symbol, line: calls[0].line, sourceSha256: sourceSha256[file] });
    [file] = imports;
    symbol = calls[0].next;
  }
}

function readingMap() {
  const terminal = 'export function metric(x) { return x + 1; }\n';
  const dynamic = 'export const optional = (name) => import(name);\n';
  const old = readingPath({ 'run.mjs': "import { metric } from './metric.mjs';\nexport const run = (x) => metric(x);\n" + dynamic,
    'metric.mjs': terminal });
  const current = readingPath({ 'run.mjs': "import { summary } from './summary.mjs';\nexport const run = (x) => summary(x);\n" + dynamic,
    'summary.mjs': "import { metric } from './measure.mjs';\nexport const summary = (x) => metric(x);\n", 'measure.mjs': terminal });
  return { current, old: { ...old, status: old.revisionSha256 === current.revisionSha256 ? 'current' : 'stale' } };
}

const frozenLog = 'SYNTHETIC FIXTURE\nWARNING [GRAPH_PENDING] Required graph export was not checked\nNOTE Optional theme unchanged\nCONTINUE [export-graph]\n';
const frozenGraph = '<svg xmlns="http://www.w3.org/2000/svg"/>\n';

function artifact(bytes, expectedSha256) {
  const sha256 = bytes === null ? null : sha(bytes);
  return { status: sha256 === null ? 'unverified-missing' : sha256 === expectedSha256 ? 'verified-bytes' : 'rejected-stale-bytes',
    sha256, expectedSha256 };
}

function runLog(logBytes, graphBytes) {
  const log = artifact(logBytes, sha(frozenLog));
  const graph = artifact(graphBytes, sha(frozenGraph));
  const lines = log.status === 'verified-bytes' ? logBytes.split('\n') : [];
  const locate = pattern => {
    const i = lines.findIndex(line => pattern.test(line));
    return i === -1 ? null : { line: i + 1, text: lines[i] };
  };
  const runtime = { namedExecutable: 'Stata', nativeExecution: 'not-run', exitCode: null,
    observedExecution: 'Node evidence-only replay of a fictional fixture' };
  const blockers = [
    ...(runtime.nativeExecution === 'passed' ? [] : ['native-runtime']),
    ...(log.status === 'verified-bytes' ? [] : ['run-log']),
    ...(graph.status === 'verified-bytes' ? [] : ['graph-export']),
  ];
  return { runtime, log, graph, warning: locate(/^WARNING \[GRAPH_PENDING\]/u), continuation: locate(/^CONTINUE /u),
    blockers, ready: blockers.length === 0 };
}

const cases = {
  'keyboard-and-dialog': () => {
    const candidate = build(true);
    return journeys(candidate, [decl('keyboard-import'), decl('choose-file', 'native-host')], [
      record('choose-file', candidate, { status: 'unsupported', reason: 'Native host dialog unavailable in Node replay', blockedStep: 'Open host file chooser' }, 'native-host'),
      record('keyboard-import', candidate, keyboardImport(candidate)),
    ]);
  },
  'missing-receipt': () => {
    const candidate = build(true);
    return journeys(candidate, [decl('import'), decl('confirm')], [record('import', candidate, drive(candidate).journey)]);
  },
  'reading-map': readingMap,
  'run-log': () => runLog(frozenLog, null),
  'stale-run-log': () => runLog(frozenLog.replace('[export-graph]', '[publish]'), ''),
  'broken-enter': () => {
    const candidate = build(false);
    const { state, journey } = drive(candidate);
    return { state, ...journeys(candidate, [decl('import')], [record('import', candidate, journey)]) };
  },
  'screenshot-and-skip': () => {
    const candidate = build(false);
    return journeys(candidate, [decl('image'), decl('skip')], [
      record('skip', candidate, { status: 'not-run' }), record('image', candidate, { screenshot: 'fictional-screen.png' }),
    ]);
  },
  'coverage-matrix': () => matrix(build(false)),
  'recovery-builds': () => {
    const first = build(true);
    const second = build(false);
    const declaration = [decl('import-recovery')];
    const receipt = record('import-recovery', first, driveRecovery(first));
    return { first: journeys(first, declaration, [receipt]), second: journeys(second, declaration,
      [receipt, record('import-recovery', second, { status: 'not-run', reason: 'Recovery not driven on this build' })]) };
  },
};

export function evaluate(name) {
  if (!Object.hasOwn(cases, name)) throw new Error('Select a known synthetic case');
  return { case: name, checkerSha256, ...cases[name]() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected one synthetic case name');
    console.log(JSON.stringify(evaluate(process.argv[2]), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
