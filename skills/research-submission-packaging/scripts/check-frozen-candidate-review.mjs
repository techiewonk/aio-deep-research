import { createHash } from 'node:crypto';

// Local synthetic records only. These checks neither authenticate reviewers nor authorize a handoff.
export const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
export const encode = record => JSON.stringify(record, null, 2) + '\n';
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

function pinned(record) {
  if (!nonempty(record?.text) || Buffer.byteLength(record.text) > 65536 || digest(record.text) !== record.sha256) {
    throw new Error('Missing or mismatched frozen record');
  }
  const data = JSON.parse(record.text);
  if (!data || Array.isArray(data) || typeof data !== 'object' || encode(data) !== record.text) {
    throw new Error('Expected canonical fixture JSON object');
  }
  return data;
}

function currentEvidence(held, candidateSha256) {
  return held ? pinned(held).candidateSha256 === candidateSha256 : false;
}

// Flags are recorded allegations; the bounded recheck inspects the held values, not the flag's conclusion.
export function auditCandidate(frozen, results, flags, { figures, citations } = {}) {
  const draft = pinned(frozen);
  const output = pinned(results);
  if (draft.resultsSha256 !== results.sha256) throw new Error('Results are not the frozen analysis output');
  const observations = flags.map(flag => {
    const { id, kind, candidateSha256, locator } = flag;
    const row = { id, kind, candidateSha256, locator, status: 'unverified', severity: 'advisory' };
    if (kind === 'quotation') row.excerpt = flag.excerpt ?? null;
    if (candidateSha256 !== frozen.sha256 || !nonempty(locator)) return row;
    let observed, expected;
    switch (kind) {
      case 'rounding':
      case 'denominator':
      case 'numeric': {
        const inDraft = draft.metrics?.[locator];
        const inOutput = output.metrics?.[locator];
        if (!inDraft || !inOutput) return row;
        if (kind === 'rounding') {
          if (!Number.isFinite(inOutput.value) || !Number.isInteger(inOutput.places) || inOutput.places < 0 || inOutput.places > 6 || typeof inDraft.display !== 'string') return row;
          observed = inDraft.display;
          expected = inOutput.value.toFixed(inOutput.places);
        } else {
          const field = kind === 'denominator' ? 'denominator' : 'value';
          observed = inDraft[field];
          expected = inOutput[field];
          if (!Number.isFinite(observed) || !Number.isFinite(expected)) return row;
        }
        break;
      }
      case 'quotation': {
        observed = draft.passages?.[locator] ?? null;
        expected = output.passages?.[locator] ?? null;
        const excerpt = flag.excerpt ?? null;
        if (!nonempty(excerpt) || excerpt !== observed || !nonempty(expected)) {
          return { ...row, excerpt, observed, expected, reviewScope: null };
        }
        break;
      }
      case 'table-reference':
        if (!draft.references?.includes(locator) || !Array.isArray(draft.tables)) return row;
        observed = draft.tables.includes(locator);
        expected = true;
        break;
      case 'data-provenance':
        if (output.requiredProvenance !== locator) return row;
        observed = nonempty(draft.provenance?.[locator]);
        expected = true;
        break;
      default: return row;
    }
    const mismatch = observed !== expected;
    const scope = flag.review?.candidateSha256 === frozen.sha256 && flag.review.resultsSha256 === results.sha256 &&
      flag.review.locator === locator && nonempty(flag.review.reviewer) && flag.review.observed === observed && flag.review.expected === expected &&
      flag.review.disposition === (mismatch ? 'confirm' : 'clear')
      ? { reviewer: flag.review.reviewer, locator, candidateSha256: frozen.sha256, resultsSha256: results.sha256,
        disposition: flag.review.disposition, authority: 'fictional-reviewer-declaration-only' }
      : null;
    const needsScope = kind === 'rounding' || kind === 'denominator';
    const status = needsScope && !scope ? 'pending-review-confirmation' :
      mismatch ? 'confirmed-by-local-recheck' : 'cleared-by-local-recheck';
    return { ...row, status, observed, expected, reviewScope: scope, severity: mismatch || (needsScope && !scope) ? 'blocker' : 'advisory' };
  });
  const checks = [
    { id: 'figures', status: !figures ? 'not-run' : !currentEvidence(figures, frozen.sha256) ? 'stale' :
      pinned(figures).result === 'pass' ? 'recorded-pass' : 'not-passed', evidenceSha256: figures?.sha256 ?? null },
    { id: 'citation-audit', status: !citations ? 'not-run' : !currentEvidence(citations, frozen.sha256) ? 'stale' :
      pinned(citations).result === 'pass' ? 'recorded-pass' : 'not-passed', evidenceSha256: citations?.sha256 ?? null },
  ];
  const blockers = [...observations.filter(row => row.severity === 'blocker').map(row => row.id),
    ...checks.filter(row => row.status !== 'recorded-pass').map(row => row.id)];
  return { candidateSha256: frozen.sha256, resultsSha256: results.sha256, observations, checks, blockers,
    status: blockers.length ? 'blocked' : 'pending-independent-review' };
}

export function reviewRetarget(prior, proposal) {
  const before = pinned(prior);
  const after = pinned(proposal);
  const fields = ['coverParagraph', 'theorem', 'result', 'bibliography'];
  for (const record of [before, after]) {
    if (Object.keys(record).length !== fields.length || !fields.every(field => nonempty(record[field]))) {
      throw new Error('Expected only the four bounded manuscript fields');
    }
  }
  const changed = fields.filter(field => before[field] !== after[field]);
  const forbidden = changed.filter(field => field !== 'coverParagraph');
  return { priorSha256: prior.sha256, proposalSha256: proposal.sha256, changed, forbidden,
    status: forbidden.length ? 'outside-retarget-scope' : 'within-retarget-scope' };
}

export function reviewObligations(priorLedger, currentChecklist, frozen, dispositions = []) {
  pinned(frozen);
  const prior = pinned(priorLedger);
  const current = pinned(currentChecklist);
  const ids = [...new Set([...prior.open, ...current.required])];
  const rows = ids.map(id => {
    const attempts = dispositions.map(held => ({ ...pinned(held), receiptSha256: held.sha256 })).filter(row => row.id === id).map(row => {
      const binding = row.candidateSha256 === frozen.sha256 && row.checklistSha256 === currentChecklist.sha256;
      const status = !binding ? 'stale' : row.kind === 'evidence' && row.result === 'pass' &&
        nonempty(row.observation) && nonempty(row.locator) ? 'current-evidence' :
        row.kind === 'waiver' && nonempty(prior.fictionalOwner) && row.declaredOwner === prior.fictionalOwner && nonempty(row.reason) ?
          'scoped-fictional-waiver' : 'insufficient';
      return { ...row, status };
    });
    return { id, carried: prior.open.includes(id), listed: current.required.includes(id), attempts,
      status: attempts.some(row => ['current-evidence', 'scoped-fictional-waiver'].includes(row.status)) ? 'disposed-for-exercise' : 'open' };
  });
  return { candidateSha256: frozen.sha256, checklistSha256: currentChecklist.sha256, priorLedgerSha256: priorLedger.sha256,
    rows, status: rows.some(row => row.status === 'open') ? 'blocked' : 'pending-independent-review' };
}

export function reviewFields(form, source) {
  const data = pinned(form);
  const facts = pinned(source);
  const rows = data.fields.map(({ id, text, max, population }) => {
    if (typeof text !== 'string' || !Number.isSafeInteger(max) || max < 1) throw new Error('Invalid mock field');
    const length = [...text].length;
    const issues = length > max ? ['length-exceeded'] : [];
    let provenance = 'not-claimed';
    if (population) {
      const hasMatch = nonempty(population.locator) && Object.hasOwn(facts, population.locator) &&
        nonempty(population.value) && text.includes(population.value) && population.kind === 'direct' &&
        population.sourceSha256 === source.sha256 && facts[population.locator] === population.value;
      provenance = hasMatch ? 'source-matched' : 'unverified';
      if (!hasMatch) issues.push('unsupported-population');
    }
    return { id, length, max, provenance, issues };
  });
  return { formSha256: form.sha256, sourceSha256: source.sha256, rows };
}

// Review a matrix of mocked outputs and observations; never interpret these as native documents.
export function reviewRecordedMatrix(source, variants) {
  const { requiredReference } = pinned(source);
  if (!nonempty(requiredReference)) throw new Error('Missing reference requirement');
  const formats = ['html', 'pdf', 'docx'];
  if (Object.keys(variants).some(key => !formats.includes(key))) throw new Error('Unknown fixture format');
  const rows = formats.map(format => {
    const { output, receipt } = variants[format] ?? {};
    const record = output ? pinned(output) : null;
    const review = receipt ? pinned(receipt) : null;
    let status = 'not-run';
    if (record && review) {
      if (record.format !== format || review.format !== format || review.sourceSha256 !== source.sha256 ||
        record.sourceSha256 !== source.sha256 || review.outputSha256 !== output.sha256) status = 'stale';
      else if (review.build !== 'recorded-success') status = 'open-build';
      else if (!Array.isArray(record.references) || !nonempty(review.locator)) status = 'open-incomplete-check';
      else status = record.references.includes(requiredReference) ? 'mock-reference-present' : 'open-missing-reference';
    }
    return { format, status, requiredReference, locator: review?.locator ?? null, outputSha256: output?.sha256 ?? null,
      receiptSha256: receipt?.sha256 ?? null, build: review?.build ?? null };
  });
  return { sourceSha256: source.sha256, mode: 'mock-records-only', rows,
    status: rows.every(row => row.status === 'mock-reference-present') ? 'native-review-not-run' : 'open' };
}
