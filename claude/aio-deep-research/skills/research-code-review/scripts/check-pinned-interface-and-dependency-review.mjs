import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export function loadFixture() {
  const text = readFileSync(new URL('../assets/pinned-interface-and-dependency-review.md', import.meta.url), 'utf8');
  const [block, extra] = text.matchAll(/^```json\r?\n([\s\S]*?)^```\r?$/gm);
  if (!block || extra) throw new Error('Expected one fictional review fixture');
  return JSON.parse(block[1]);
}

// Bounded replay: compare the supplied response only, not every OpenAPI construct.
export function compareInterfaces({ contracts, clients, rates, rateReader }) {
  const pointer = '/paths/~1inventory/get/responses/200/content/application~1json/schema';
  const snapshots = contracts.map(({ revision, ...body }) => ({ revision,
    sha256: createHash('sha256').update(JSON.stringify(body)).digest('hex'),
    schema: body.paths['/inventory'].get.responses['200'].content['application/json'].schema }));
  const [a, b] = snapshots;
  const cite = (snapshot, suffix) => ({ revision: snapshot.revision, sha256: snapshot.sha256, pointer: `${pointer}${suffix}` });
  const findings = [];
  for (const key of a.schema.required) {
    if (!b.schema.required.includes(key)) findings.push({ key, change: 'removed-required', impact: 'breaking',
      locations: [cite(a, `/required/${a.schema.required.indexOf(key)}`), cite(b, '/required')] });
  }
  for (const [key, props] of Object.entries(b.schema.properties)) {
    const before = a.schema.properties[key];
    if (!before && !b.schema.required.includes(key)) findings.push({ key, change: 'added-optional',
      impact: 'nonbreaking-for-tolerant-readers', locations: [cite(a, '/properties'), cite(b, `/properties/${key}`)] });
    if (before?.['x-unit'] !== undefined && props['x-unit'] !== undefined && before['x-unit'] !== props['x-unit']) {
      findings.push({ key, change: 'unit-changed', impact: 'breaking', units: [before['x-unit'], props['x-unit']],
        locations: [a, b].map(snapshot => cite(snapshot, `/properties/${key}/x-unit`)),
        affected: clients.filter(c => c.field === key && c.expects === before['x-unit'] && c.inspection !== 'unknown')
          .map(c => c.location) });
    }
  }
  return { findings, unknown: clients.filter(c => c.inspection === 'unknown').map(c => c.location),
    rates: rates.map(row => ({ ...row, consumer: rateReader,
      disposition: !Object.hasOwn(row, 'denominator') && row.afterValue === 0 ? 'invalid-input-masked-as-zero' :
        row.denominator > 0 && row.numerator === 0 && row.afterValue === 0 ? 'legitimate-zero' : 'not-classified' })) };
}

export function threadHistory(thread, proposedHead, disposition) {
  const fresh = disposition?.thread === thread.id && disposition.head === proposedHead &&
    disposition.anchor && disposition.pin && disposition.status === 'follow-up-open' ? disposition : null;
  return { id: thread.id, originalHead: thread.head, originalAnchor: thread.anchor, proposedHead,
    anchorStatus: thread.head !== proposedHead || thread.movedDiscussion ? 'stale' : 'current', disposition: fresh,
    resolution: 'open' };
}

// The fixed Markdown forms below cover the shelf guide only. Do not execute guide examples.
export function compareDocumentation(docs, observation) {
  const cite = location => `${docs.revision}#${location}`;
  const issue = (kind, line, source, value) => ({ kind, guide: cite(`guide.md:${line}`), source: cite(source), value });
  const headings = new Map(docs.guide.flatMap((text, i) => {
    const title = /^#+ (.+)$/.exec(text)?.[1];
    return title ? [[title.toLowerCase().replaceAll(' ', '-'), i + 1]] : [];
  }));
  const rows = docs.guide.flatMap((text, i) => {
    const line = i + 1;
    const ref = /\]\(#([a-z-]+)\)/.exec(text)?.[1];
    if (ref) return [issue(headings.has(ref) ? 'known-good-anchor' : 'broken-anchor', line,
      headings.has(ref) ? `guide.md:${headings.get(ref)}` : 'guide.md#heading-index', ref)];
    const option = /`(--[a-z-]+)`/.exec(text)?.[1];
    if (option && !docs.options.includes(option)) return [issue('obsolete-option', line, docs.optionSource, option)];
    const example = /^Output example: (.+)$/.exec(text)?.[1];
    if (example) return Object.keys(JSON.parse(example)).filter(key => !docs.keys.includes(key))
      .map(key => issue('removed-output-key', line, docs.keySource, key));
    return [];
  });
  const defaultLine = docs.guide.findIndex(text => /^Default format: /.test(text)) + 1;
  const documented = defaultLine ? /^Default format: (.+)\.$/.exec(docs.guide[defaultLine - 1])?.[1] : undefined;
  const dryLine = docs.guide.indexOf('Dry run creates no files.') + 1;
  const valid = observation?.revision === docs.revision && observation.site;
  const created = valid ? observation.after.filter(name => !observation.before.includes(name)) : [];
  return { rows, exampleExecution: 'not-run', configuration: docs.configuration, otherCommand: docs.otherCommand,
    dryRun: { guide: dryLine ? cite(`guide.md:${dryLine}`) : null, created,
      observation: valid ? observation.site : null, status: !dryLine || !valid ? 'unassessed' :
        created.length ? 'contradicted' : 'consistent-with-fixture' },
    defaults: { documented, guide: defaultLine ? cite(`guide.md:${defaultLine}`) : null,
      help: [docs.helpDefault, cite(docs.helpSource)], source: [docs.sourceDefault, cite(docs.defaultSource)],
      observed: valid ? [observation.format, observation.site] : null, scope: 'isolated-no-override',
      status: !valid || !documented || observation.format !== docs.helpDefault || observation.format !== docs.sourceDefault
        ? 'unresolved' : documented === observation.format ? 'consistent-with-fixture' : 'documented-default-mismatch' } };
}

export function compareDependencies({ base, head, before, after }) {
  const key = ({ kind, from, to }) => JSON.stringify([kind, from, to]);
  const direct = edge => edge.kind === 'call' || edge.kind === 'test';
  const old = new Map(before.filter(direct).map(edge => [key(edge), edge]));
  const current = new Map(after.filter(direct).map(edge => [key(edge), edge]));
  const at = (revision, { site }) => `${revision}#${site}`;
  return {
    unchanged: [...current.values()].filter(edge => old.has(key(edge))).map(edge => ({ ...edge,
      sites: [at(base, old.get(key(edge))), at(head, edge)] })),
    confirmedNewCallers: [...current.values()].filter(edge => edge.kind === 'call' && !old.has(key(edge)))
      .map(edge => ({ ...edge, location: at(head, edge) })),
    removedTests: [...old.values()].filter(edge => edge.kind === 'test' && !current.has(key(edge)))
      .map(edge => ({ ...edge, location: at(base, edge) })),
    uncertain: after.filter(edge => !direct(edge)).map(edge => ({ ...edge, location: at(head, edge),
      disposition: edge.kind === 'inferred-data-flow' ? 'inferred' : 'unknown', coverage: 'untested' })),
  };
}

// Reconstruct a toy inventory from the pinned selections; no package manager or code execution.
function rebuildToyInventory(lock) {
  const selections = new Map([['shelf-format', lock.locked]]);
  const selected = selections.get('shelf-format');
  return selected === lock.required ? { status: 'passed', inventory: [...selections] } :
    { status: 'failed', reason: 'version-mismatch', required: lock.required, selected };
}

export function debtRegister({ head, lock, converter, replay }) {
  const rebuild = rebuildToyInventory(lock);
  const mismatch = rebuild.status === 'failed';
  const pinnedReplay = replay?.head === head && replay.pin === lock.pin && replay.clean === true;
  const lockStatus = !mismatch && pinnedReplay && replay.result === 'passed' ? 'closure-recorded' : 'open';
  const parity = converter.before.length === converter.after.length && converter.before.every((x, i) => x === converter.after[i]);
  const rows = [
    { id: 'lock', rank: mismatch ? 1 : 2, location: lock.pin, status: lockStatus,
      rebuild, effort: 'regenerate and review lock',
      closureCheck: 'Pinned clean replay of the corrected lock must pass.' },
    { id: 'converter', rank: 2, location: converter.pin, status: converter.supported ? 'no-transition-debt' : 'open',
      recommendation: parity ? 'keep-with-follow-up' : 'revert-pending-investigation', effort: 'replace and retest converter',
      closureCheck: 'Use a supported converter and replay the same inputs without changing outputs.' },
    { id: 'cosmetic', rank: 3, status: 'open', effort: 'one formatting pass', closureCheck: 'Review the formatting diff.' },
  ];
  return rows.sort((a, b) => a.rank - b.rank);
}

export function reviewScripts(scripts) {
  const severity = { blocking: 0, advisory: 0 };
  const receipts = scripts.map(row => {
    // Static scope: one single-argument function, optional comments, and one bare return.
    const lines = row.source?.map((line, i) => ({ line: line.trim(), number: i + 1 }))
      .filter(({ line }) => line && !line.startsWith('#'));
    const argument = /^(?:\w+) <- function\((\w+)\) \{$/.exec(lines?.[0]?.line)?.[1];
    const returned = /^return\((\w+)\)$/.exec(lines?.[1]?.line)?.[1];
    if (!row.revision || !argument || !returned || lines.length !== 3 || lines[2].line !== '}') {
      return { path: row.path, status: 'uninspected', runtime: row.runtime };
    }
    const location = `${row.revision}#${row.path}:${lines[1].number}`;
    const findings = returned === argument ? [] : [{ id: 'hidden-global-state', severity: 'blocking', location,
      evidence: `Returns ${returned}, not the only local parameter ${argument}.` }];
    severity.blocking += findings.length;
    return { path: row.path, runtime: row.runtime, location, findings, status: findings.length ? 'findings' : 'checked-clean' };
  });
  return { receipts, inspected: receipts.filter(row => row.status !== 'uninspected').length, severity };
}
