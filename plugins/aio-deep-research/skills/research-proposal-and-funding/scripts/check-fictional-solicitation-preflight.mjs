import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { reviewAmendedApplication } from './check-amended-application-preflight.mjs';

const assetURL = new URL('../assets/fictional-solicitation-preflight-examples.md', import.meta.url);
const amendedAssetURL = new URL('../assets/amended-application-preflight.md', import.meta.url);

// Only trusted, bundled examples; this is not a parser for external funding packets.
export function loadExamples() {
  const text = readFileSync(assetURL, 'utf8');
  const block = text.match(/^```jsonl fictional-preflight\r?\n([\s\S]*?)^```\r?$/m);
  if (!block) throw new Error('Missing fictional preflight fixtures');
  const fixtures = block[1].trimEnd().split(/\r?\n/).map(line => JSON.parse(line));
  return Object.fromEntries(fixtures.map(fixture => [fixture.id, fixture]));
}

const at = (record, path) => path.split('.').reduce((value, key) =>
  value != null && Object.hasOwn(value, key) ? value[key] : undefined, record);
const present = value => typeof value === 'string' && value.trim().length > 0;

function observe(packet, { code, clause, wording, path, op, expected, otherPath }) {
  const actual = at(packet, path);
  const other = otherPath ? at(packet, otherPath) : undefined;
  let pass;
  switch (op) {
    case 'eq': pass = actual === expected; break;
    case 'lte': pass = Number.isInteger(actual) && actual >= 0 && actual <= expected; break;
    case 'oneOf': pass = expected.includes(actual); break;
    case 'present': pass = present(actual); break;
    case 'both-present': pass = present(actual) && present(other); break;
    case 'same': pass = present(actual) && present(other) && actual === other; break;
    case 'excludes-marker':
      pass = present(actual) && !actual.toLowerCase().includes(expected.toLowerCase());
      break;
    default: throw new Error(`Unknown fixture operation: ${op}`);
  }
  return { code, clause, wording, path, observed: actual ?? null,
    ...(otherPath ? { otherPath, otherObserved: other ?? null } : {}),
    ...(expected !== undefined ? { expected } : {}),
    status: pass ? 'matched' : 'blocked' };
}

export function preflight({ call, packet, alternate }) {
  const intake = (call.intake ?? []).map(rule => observe(packet, rule));
  const intakeBlocked = intake.some(row => row.status === 'blocked');
  const draft = intakeBlocked ? [] : call.draft.map(rule => observe(packet, rule));
  const alternateFormat = alternate && !intakeBlocked ? {
    call: alternate.pin,
    checks: alternate.draft.map(rule => observe(packet, rule)),
  } : null;
  return {
    call: call.pin, packet: packet.pin, packetStatus: 'unsent',
    status: [...intake, ...draft].some(row => row.status === 'blocked') ? 'blocked' : 'no-fixture-blockers',
    draftStatus: intakeBlocked ? 'not-reviewed' : 'checked',
    intake, draft, alternateFormat,
    approval: 'not-determined',
  };
}

export function reviewExportResponse({ response }, asset = readFileSync(amendedAssetURL)) {
  const preflight = reviewAmendedApplication(asset);
  const lines = asset.toString('utf8').split(/\r?\n/);
  const draftLine = lines[lines.indexOf('```jsonl amended-application-preflight') + 3];
  if (createHash('sha256').update(draftLine, 'utf8').digest('hex') !== preflight.draft.sha256) {
    throw new Error('Export does not match preflight draft pin');
  }
  const change = preflight.changes.find(({ after }) => after.clause === response.clause);
  if (!change) throw new Error('Reviewer response does not reference an amended clause');
  const observed = at(JSON.parse(draftLine), response.exportPath) ?? null;
  // The promised fix belongs to the response log, not to the frozen export.
  const reviewerFinding = {
    ...response, wording: change.after.text, observed,
    status: observed === response.promisedValue ? 'verified-in-export' : 'open',
  };
  return { ...preflight, reviewerFinding };
}

// The v0.2.0 entry re-exports this module; run only when either path is invoked directly.
const invoked = process.argv[1] && pathToFileURL(process.argv[1]).href;
if (invoked === import.meta.url || invoked === new URL('./check-fictional-solicitation-preflight.mjs', import.meta.url).href) {
  try {
    const id = process.argv[2];
    const examples = loadExamples();
    if (process.argv.length !== 3 || !Object.hasOwn(examples, id)) {
      throw new Error(`Choose one bundled example: ${Object.keys(examples).join(', ')}`);
    }
    const fixture = examples[id];
    const report = fixture.response ? reviewExportResponse(fixture) : preflight(fixture);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === 'blocked' ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
