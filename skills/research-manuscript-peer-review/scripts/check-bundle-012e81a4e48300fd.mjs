import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = ({ bytes, revision }) => {
  if (typeof bytes !== 'string' || revision !== sha(bytes)) throw new Error('Snapshot revision mismatch');
  return JSON.parse(bytes);
};
const located = (snapshot, row) => ({ revision: snapshot.revision, locator: row.locator });
const issue = (id, severity, disposition, ...evidence) => ({ id, severity, disposition, evidence });

// Input rows are a scoped transcription of frozen evidence, not a manuscript extractor.
export function auditManuscript(snapshot) {
  const { abstract, table, supplement, results, figures, supplementLinks, mechanics, pages } = pin(snapshot);
  const at = row => located(snapshot, row);
  const findings = [];
  if (abstract.value === table.value && abstract.endpoint !== table.endpoint) {
    const endpointAt = row => ({ ...at(row), value: row.value, endpoint: row.endpoint });
    findings.push(issue('equal-value-different-endpoint', 'major', 'author-reconcile-endpoints', endpointAt(abstract), endpointAt(table)));
  }
  if (supplement.cohort !== table.cohort) {
    const cohortAt = row => ({ ...at(row), cohort: row.cohort, cohortRevision: row.cohortRevision });
    findings.push(issue('supplement-cohort-mismatch', 'major',
      supplement.cohortRevision < table.cohortRevision ? 'author-refresh-stale-count' : 'author-reconcile-counts', cohortAt(supplement), cohortAt(table)));
  }
  if (!table.denominatorNote) {
    findings.push(issue('denominator-note-missing', 'major', 'author-state-denominator', at(table)));
  }
  for (const row of results) {
    const figure = figures.find(figure => figure.id === row.figure);
    if (!figure) {
      findings.push(issue('figure-not-in-inventory', 'major', 'author-check-inventory-or-correct-callout', at(row)));
      continue;
    }
    const panel = figure.panels.find(panel => panel.id === row.panel);
    if (!panel) {
      findings.push(issue('panel-not-in-legend', 'major', 'author-correct-callout-or-legend', at(row), at(figure)));
    } else if (panel.observation !== row.observation) {
      const match = figure.panels.find(panel => panel.observation === row.observation);
      if (match) findings.push(issue('observation-assigned-to-other-panel', 'major', 'author-reconcile-callout-and-legend', at(row), at(panel), at(match)));
      else findings.push(issue('observation-not-in-legend', 'major', 'author-check-observation-and-legend', at(row), at(panel)));
    }
  }
  const resolved = new Set(results.map(row => row.figure));
  for (const link of supplementLinks) {
    const target = figures.find(figure => figure.supplement && figure.id === link.target);
    if (!target) findings.push(issue('supplement-link-unresolved', 'major', 'author-correct-target-or-supply-exhibit', at(link)));
    else resolved.add(target.id);
  }
  const coverage = pages.map(page => ({ ...at(page), status: page.readable === true ? 'checked' : 'unchecked' }));
  const coverageComplete = coverage.length > 0 && coverage.every(page => page.status === 'checked');
  for (const figure of figures.filter(figure => figure.supplement && !resolved.has(figure.id))) {
    findings.push({ ...issue('supplement-orphan', 'minor', 'author-cite-or-remove-exhibit', at(figure)),
      scope: coverageComplete ? 'all-listed-pages' : 'provisional-unread-pages' });
  }
  const exhibits = figures.map(figure => {
    const match = results.find(row => row.figure === figure.id && figure.panels.some(panel => panel.id === row.panel && panel.observation === row.observation));
    const consistent = Boolean(match) && !findings.some(finding => finding.evidence.some(({ locator }) =>
      locator === figure.locator || figure.panels.some(panel => panel.locator === locator)));
    return { id: figure.id, ...at(figure), rendering: 'unchecked',
      ...(consistent ? { verdict: 'verified-text-only', severity: 'none', disposition: 'no-author-action-for-text-match',
        evidence: [at(match), at(figure.panels.find(panel => panel.id === match.panel))] } : { verdict: 'not-verified' }) };
  });
  const mechanical = auditMechanics(snapshot, mechanics);
  return { findings, exhibits, coverage, coverageComplete, ...mechanical,
    reviewComplete: coverageComplete && findings.length === 0 && mechanical.mechanicsFindings.length === 0 };
}

function auditMechanics(snapshot, { abbreviation, expansion, requiredHeading, lines }) {
  const useAt = line => line.text.split(/[^A-Za-z0-9]+/u).includes(abbreviation);
  const first = lines.findIndex(useAt);
  const definition = lines.findIndex(line => line.text.includes(`${expansion} (${abbreviation})`));
  const heading = lines.find(line => line.role === 'results-heading');
  const at = row => located(snapshot, row);
  const mechanicsFindings = [];
  if (first !== -1 && (definition === -1 || first < definition)) {
    const locations = definition === -1 ? [lines[first]] : [lines[first], lines[definition]];
    mechanicsFindings.push(issue('abbreviation-before-expansion', 'minor', 'author-expand-at-first-use', ...locations.map(at)));
  }
  if (heading && heading.text !== requiredHeading) {
    mechanicsFindings.push(issue('house-style-heading', 'minor', 'author-use-supplied-heading', at(heading)));
  }
  return { mechanicsFindings, similarity: 'not-assessed' };
}

export function auditLessons(previous, current) {
  const { slides: before } = pin(previous);
  const { slides: after } = pin(current);
  const definitions = slides => slides.flatMap(slide => (slide.definitions ?? []).map(row => ({ ...row, locator: slide.locator })));
  const earlier = definitions(before);
  const later = definitions(after);
  const prior = row => located(previous, row);
  const next = row => located(current, row);
  const findings = [];
  for (const [index, slide] of after.entries()) {
    for (const { concept, symbol } of slide.requires ?? []) {
      const matches = row => row.concept === concept && row.symbol === symbol;
      if (definitions(after.slice(0, index + 1)).some(matches) || earlier.some(matches)) continue;
      const definedLater = later.find(matches);
      if (definedLater) findings.push(issue('late-exercise-prerequisite', 'major', 'instructor-move-definition-before-exercise', next(slide), next(definedLater)));
      else findings.push(issue('undefined-symbol', 'major', 'instructor-define-symbol-before-use', next(slide)));
    }
    for (const { concept, symbol } of slide.uses ?? []) {
      const old = earlier.find(row => row.concept === concept);
      if (old && old.symbol !== symbol) findings.push(issue('notation-changed', 'minor', 'instructor-align-or-explain-notation', prior(old), next(slide)));
      if (!earlier.some(row => row.symbol === symbol) && !definitions(after.slice(0, index + 1)).some(row => row.symbol === symbol)) {
        findings.push(issue('undefined-symbol', 'major', 'instructor-define-symbol-before-use', next(slide)));
      }
    }
  }
  const priorities = ['late-exercise-prerequisite', 'undefined-symbol', 'notation-changed'];
  return findings.sort((a, b) => priorities.indexOf(a.id) - priorities.indexOf(b.id)).map((row, i) => ({ rank: i + 1, ...row }));
}

// Only the toy fixture's table/title, callout and printed-footer syntax is recognized.
// The native report must come from the repository page extractor for these exact bytes.
export function auditThesisPdf(bytes, receipt) {
  const revision = sha(bytes);
  if (revision !== receipt.sourceSha256 || !Number.isSafeInteger(receipt.pageCount) || receipt.pageCount < 1 ||
      receipt.pages.length !== receipt.pageCount) throw new Error('PDF snapshot or inventory mismatch');
  const pages = receipt.pages.map(({ page, text, textSha256, status }, index) => {
    if (page !== index + 1 || sha(text) !== textSha256 || status !== (text.trim() ? 'native-text' : 'no-text-extracted')) {
      throw new Error('PDF page evidence mismatch');
    }
    const printed = /^\s*Printed ([ivx]+|[0-9]+)\s*$/mu.exec(text)?.[1] ?? null;
    return { revision, physical: page, printed, status: printed && status === 'native-text' ? 'checked' : 'unchecked', text };
  });
  const holdings = new Map(pages.filter(page => page.status === 'checked').flatMap(page => {
    const title = /^\s*Table (\d+): ([^\n]+)$/mu.exec(page.text);
    return title ? [[title[2].trim(), { number: title[1], page }]] : [];
  }));
  const findings = [];
  for (const page of pages.filter(page => page.status === 'checked')) {
    const callout = /^\s*See Table (\d+) for ([^\n]+)$/mu.exec(page.text);
    const table = callout && holdings.get(callout[2].trim());
    if (table && table.number !== callout[1]) {
      const at = ({ physical, printed }, locator) => ({ revision, physical, printed, locator });
      findings.push(issue('table-misidentified', 'major', 'author-correct-table-callout',
        at(page, `See Table ${callout[1]} for ${callout[2].trim()}`), at(table.page, `Table ${table.number}: ${callout[2].trim()}`)));
    }
  }
  const coverage = pages.map(({ text, ...record }) => record);
  const coverageComplete = coverage.every(page => page.status === 'checked');
  return { coverage, coverageComplete, findings, reviewComplete: coverageComplete && findings.length === 0 };
}
