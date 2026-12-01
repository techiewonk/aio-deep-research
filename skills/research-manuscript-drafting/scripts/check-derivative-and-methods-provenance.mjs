import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => sha(JSON.stringify(value));
const text = value => typeof value === 'string' && value.trim() !== '';
const fields = ['population', 'effect', 'comparator', 'limitation', 'lower', 'upper'];

// Declared canonical fields, not translations inferred from prose.
export function sourcePin(source) {
  return digest([source.revision, ...fields.map(field => source[field])]);
}

export function draftPin(draft) {
  return digest([draft.id, draft.locale, draft.prose, ...fields.map(field => draft.facts[field] ?? null)]);
}

export function reviewDerivatives(source, drafts) {
  if (!text(source.revision) || fields.some(field =>
    field === 'population' || field === 'comparator' || field === 'limitation'
      ? !text(source[field]) : !Number.isFinite(source[field])) || source.lower > source.upper) {
    throw new TypeError('A complete frozen result is required');
  }
  if (drafts.length !== 2 || drafts[0].id === drafts[1].id ||
      drafts.some(draft => !text(draft.id) || !text(draft.prose) || !draft.facts)) {
    throw new TypeError('Two distinct derivative drafts are required');
  }
  const sourceSha256 = sourcePin(source);
  return { sourceSha256, derivatives: drafts.map(draft => {
    const draftSha256 = draftPin(draft);
    const findings = fields.flatMap(field => {
      const observed = draft.facts[field] ?? null;
      return observed === source[field] ? [] : [{
        code: observed === null || observed === '' ? 'omitted-field' : 'changed-field',
        field, expected: source[field], observed,
      }];
    });
    const review = !draft.review ? 'unrecorded' :
      draft.review.sourceSha256 === sourceSha256 && draft.review.draftSha256 === draftSha256 ?
        'current-record-only' : 'stale';
    return { id: draft.id, locale: draft.locale, prose: draft.prose, draftSha256,
      findings, review, disposition: 'held' };
  }) };
}

export function reviewAbstracts(source, drafts, limits, files) {
  const report = reviewDerivatives(source, drafts);
  if (!drafts.some(d => d.locale === 'zh') || !drafts.some(d => d.locale === 'en')) {
    throw new TypeError('One Chinese and one English abstract are required');
  }
  for (const derivative of report.derivatives) {
    const { locale, prose, findings } = derivative;
    const max = limits[locale];
    if (!Number.isSafeInteger(max) || max < 1) throw new TypeError('Positive locale cap required');
    const count = locale === 'zh' ? [...prose.matchAll(/\p{Script=Han}/gu)].length :
      [...prose.matchAll(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu)].length;
    if (count > max) findings.push({ code: 'locale-length', locale, count, max });
    if (!count || /[\r\n]/u.test(prose.trim())) findings.push({ code: 'not-one-paragraph', locale });
  }
  if (!Buffer.isBuffer(files.editable) || !files.editable.length ||
      !Buffer.isBuffer(files.pdf) || !files.pdf.length) throw new TypeError('Two nonempty byte buffers required');
  const editableSha256 = sha(files.editable);
  const pdfSha256 = sha(files.pdf);
  const abstractPins = Object.fromEntries(report.derivatives.map(d => [d.locale, d.draftSha256]));
  const record = files.record;
  const current = record?.sourceSha256 === report.sourceSha256 &&
    record.editableSha256 === editableSha256 && record.pdfSha256 === pdfSha256 &&
    Object.keys(abstractPins).every(locale => record.abstractPins?.[locale] === abstractPins[locale]);
  const fileFinding = current ? null : record ? 'stale-pdf-record' : 'missing-pdf-record';
  const submission = files.submission;
  // Compare a supplied local selection to the exact current package, never issue approval.
  const packageSha256 = digest([report.sourceSha256, editableSha256, pdfSha256, abstractPins.en, abstractPins.zh]);
  const selectionCurrent = current && report.derivatives.every(d => !d.findings.length) &&
    text(submission?.id) && submission.packageSha256 === packageSha256;
  return { ...report, fileFinding, packageSha256, inputPins: { editableSha256, pdfSha256, abstractPins },
    submission: selectionCurrent ? { id: submission.id, packageSha256, abstractPins, disposition: 'held' } : null };
}

const identifiers = value => value.match(/[A-Za-z_][A-Za-z0-9_]*/gu) ?? [];
const formula = /^[A-Za-z0-9_+*/=(). \t-]+$/u;

export function reviewMethods(snapshot, plan) {
  const { revision, files } = snapshot;
  const { modules, connection, objective } = plan;
  if (!text(revision) || modules.length !== 2 || modules[0].id === modules[1].id ||
      !modules.every(m => text(m.id) && text(m.prose) && text(m.symbol) && text(m.bottleneck) &&
        text(m.question) && text(m.rationale) && ['untested', 'not-stated'].includes(m.rationaleStatus)) ||
      connection.from !== modules[0].id || connection.to !== modules[1].id ||
      !text(connection.output) || !text(connection.input) ||
      !formula.test(objective.expression) || !identifiers(objective.expression).length) {
    throw new TypeError('Expected two linked module declarations and a simple ASCII objective');
  }
  const findings = [];
  const crosswalk = modules.map(module => {
    const { id, prose, symbol, bottleneck, question, rationale, rationaleStatus, anchor } = module;
    const bytes = Object.hasOwn(files, anchor.file) ? files[anchor.file] : null;
    const line = Number.isSafeInteger(anchor.line) && anchor.line > 0 && Buffer.isBuffer(bytes) ?
      bytes.toString('utf8').split(/\r?\n/u)[anchor.line - 1] : undefined;
    const bound = anchor.revision === revision && Buffer.isBuffer(bytes) && sha(bytes) === anchor.sha256 &&
      text(anchor.excerpt) && line === anchor.excerpt && identifiers(line).includes(symbol);
    if (!bound) findings.push({ code: 'unmatched-code-anchor', id });
    if (!identifiers(prose).includes(symbol)) findings.push({ code: 'lost-code-identifier', id, symbol });
    if (module.difference && (!bound || module.difference.expectedLine !== line || !text(line))) {
      findings.push({ code: 'claimed-difference-absent-at-anchor', id, expected: module.difference.expectedLine,
        observed: bound ? line : null });
    }
    if (rationaleStatus === 'untested') findings.push({ code: 'untested-rationale', id, question });
    return { id, prose, symbol, bottleneck, question, rationale, rationaleStatus,
      code: bound ? { ...anchor } : null };
  });
  if (connection.output !== connection.input) findings.push({ code: 'interface-mismatch', ...connection });
  const definitions = objective.definitions;
  const undefinedSymbols = [...new Set(identifiers(objective.expression))].filter(symbol =>
    !Object.hasOwn(definitions, symbol) || !text(definitions[symbol]));
  for (const symbol of undefinedSymbols) findings.push({ code: 'undefined-objective-symbol', symbol });
  return { crosswalk, findings, objective: { expression: objective.expression, undefinedSymbols,
    disposition: undefinedSymbols.length ? 'blocked' : 'defined-record-only' }, disposition: 'held' };
}
