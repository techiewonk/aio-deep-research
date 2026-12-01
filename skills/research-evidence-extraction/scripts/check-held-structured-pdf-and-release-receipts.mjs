import { digest } from './held-text-pins.mjs';
import { inventoryTex } from './check-held-tex-inventory.mjs';

const need = (condition, message) => { if (!condition) throw new Error(message); };
const id = value => typeof value === 'string' && /^[\w.-]{1,64}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 512 && value.trim().length > 0;
const int = (n, min, max = 10000) => Number.isInteger(n) && n >= min && n <= max;
const list = (value, min, max, message) => {
  need(Array.isArray(value) && value.length >= min && value.length <= max, message);
  return value;
};
const equal = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
const decode = new TextDecoder('utf-8', { fatal: true });
const kinds = new Set(['heading', 'reference', 'text', 'cell', 'caption', 'figure', 'equation']);

function pin(artifact) {
  const { id: artifactId, version, bytes, sha256 } = artifact ?? {};
  need(id(artifactId) && id(version) && Buffer.isBuffer(bytes) && int(bytes.length, 1, 65536) &&
    digest(bytes) === sha256, 'invalid artifact pin');
  return { id: artifactId, version, sha256 };
}

function held(artifact) {
  const identity = pin(artifact);
  return { identity, body: JSON.parse(decode.decode(artifact.bytes)) };
}

function bound(view, source) {
  need(view.identity.version === source.version && view.body.sourceId === source.id &&
    view.body.sourceSha256 === source.sha256 && view.identity.sha256 !== source.sha256, 'source binding mismatch');
}

function cell(region) {
  if (region.kind !== 'cell') return null;
  const { table, row, column } = region;
  need(id(table) && int(row, 1) && int(column, 1), 'invalid table cell');
  return { table, row, column };
}

function pages(body, source, reference) {
  const out = new Map();
  for (const page of list(body.pages, reference ? 1 : 0, 16, 'invalid page inventory')) {
    const { physical, printed, width, height, rotation, mode } = page;
    need(int(physical, 1, 16) && !out.has(physical) && (printed === null || text(printed)) &&
      int(width, 1) && int(height, 1) && [0, 90, 180, 270].includes(rotation) &&
      ['native', 'image-observation-supplied', 'unknown'].includes(mode), 'invalid physical page');
    const regions = new Map();
    const cells = new Set();
    for (const r of list(page.regions, 0, 64, 'invalid region inventory')) {
      need(id(r.id) && !regions.has(r.id) && kinds.has(r.kind) &&
        Array.isArray(r.box) && r.box.length === 4 && r.box.every((n, i) => int(n, i < 2 ? 0 : 1)) &&
        r.box[0] + r.box[2] <= width && r.box[1] + r.box[3] <= height &&
        [null, 'native', 'ocr'].includes(r.method) && (r.text === null || text(r.text)) &&
        (r.text === null ? r.method === null : r.method !== null) &&
        (r.method === 'ocr' ? Number.isFinite(r.confidence) && r.confidence >= 0 && r.confidence <= 1 : r.confidence === undefined) &&
        (!reference || r.method !== 'ocr'), 'invalid region');
      const atCell = cell(r);
      if (atCell) {
        const key = `${atCell.table}/${atCell.row}/${atCell.column}`;
        need(!cells.has(key), 'duplicate physical cell');
        cells.add(key);
      }
      regions.set(r.id, { locator: { source, physical, printed, rotation, region: r.id, box: r.box, cell: atCell },
        kind: r.kind, text: r.text, method: r.method, confidence: r.confidence });
    }
    out.set(physical, { physical, printed, width, height, rotation, mode, regions });
  }
  if (reference) need([...out.keys()].every((n, i) => n === i + 1), 'incomplete reference page inventory');
  return out;
}

function comparePage(expected, candidate, minConfidence) {
  const { regions, ...page } = expected;
  const issues = [];
  if (!candidate) issues.push('missing-physical-page');
  else if (['width', 'height', 'printed', 'rotation'].some(k => page[k] !== candidate[k])) issues.push('page-locator-mismatch');
  const usable = candidate && !issues.length ? candidate.regions : new Map();
  const order = [...regions.keys()].filter(key => usable.has(key));
  if (!equal(order, [...usable.keys()].filter(key => regions.has(key)))) issues.push('reading-order-mismatch');
  if ([...usable.keys()].some(key => !regions.has(key))) issues.push('unexpected-region');
  const results = [...regions].map(([key, ref]) => {
    const got = usable.get(key);
    const flags = [];
    if (got?.method === 'ocr' && got.confidence < minConfidence) flags.push('low-confidence-ocr');
    if (!got) flags.push(ref.kind === 'cell' ? 'missing-cell' : 'missing-region');
    else if (ref.kind !== got.kind || !equal(ref.locator.box, got.locator.box) ||
      JSON.stringify(ref.locator.cell) !== JSON.stringify(got.locator.cell)) flags.push('region-locator-mismatch');
    if (got?.text != null && ref.text != null && got.text !== ref.text) {
      const minus = value => (value.match(/[-−]/gu) ?? []).length;
      flags.push(minus(ref.text) > minus(got.text) ? 'dropped-minus' : 'text-mismatch');
      if (ref.kind === 'cell' && [...regions.values()].some(other => other !== ref && other.text === got.text &&
        other.locator.cell?.table === ref.locator.cell.table && other.locator.cell.row === ref.locator.cell.row &&
        other.locator.cell.column !== ref.locator.cell.column)) flags.push('possible-swapped-column');
    }
    const state = flags.length ? 'source-review-required' : !got?.text ? 'text-unavailable' :
      ref.text === null || page.mode !== 'native' ? 'unreviewed' : 'matches-supplied-reference';
    return { at: ref.locator, kind: ref.kind, candidate: got ?? null, state, flags };
  });
  if (results.some(row => row.at.cell && row.flags.some(flag => ['missing-cell', 'region-locator-mismatch'].includes(flag)))) {
    issues.push('table-shape-mismatch');
  }
  if (page.mode === 'image-observation-supplied' && !results.some(row => row.candidate?.method === 'ocr')) {
    issues.push('ocr-unavailable');
  }
  return { ...page, issues, regions: results,
    disposition: issues.length || results.some(row => row.state !== 'matches-supplied-reference') || !results.length
      ? 'source-review-required' : 'matches-supplied-inventory' };
}

// The reference inventory is a supplied observation record, not an authenticated reviewer or a parse of the PDF bytes.
export function structuredPdfBatch(inputs, { minConfidence = 0.9 } = {}) {
  need(Number.isFinite(minConfidence) && minConfidence >= 0 && minConfidence <= 1, 'invalid OCR threshold');
  return list(inputs, 1, 8, 'invalid batch').map(({ pdf, reference, derivatives }) => {
    const source = pin(pdf);
    const ref = held(reference);
    bound(ref, source);
    const expected = pages(ref.body, source, true);
    const locate = (physical, region) => expected.get(physical)?.regions.get(region);
    const mappings = new Map();
    for (const { section, physical, region } of list(ref.body.headings, 0, 64, 'invalid headings')) {
      const row = locate(physical, region);
      need(text(section) && row?.kind === 'heading', 'unbound heading');
      if (!mappings.has(section)) mappings.set(section, []);
      const anchors = mappings.get(section);
      need(!anchors.includes(row.locator), 'duplicate heading anchor');
      anchors.push(row.locator);
    }
    const references = new Map();
    for (const { key, parts } of list(ref.body.references, 0, 64, 'invalid references')) {
      need(id(key) && !references.has(key), 'invalid reference key');
      const anchors = list(parts, 1, 16, 'invalid reference parts').map(({ physical, region }) => {
        const row = locate(physical, region);
        need(row?.kind === 'reference', 'unbound reference');
        return row.locator;
      });
      need(new Set(anchors).size === anchors.length, 'duplicate reference anchor');
      references.set(key, anchors);
    }
    const reports = list(derivatives, 1, 8, 'invalid derivative set').map(artifact => {
      try {
        const view = held(artifact);
        bound(view, source);
        const found = pages(view.body, source, false);
        const results = [...expected].map(([physical, page]) => comparePage(page, found.get(physical), minConfidence));
        const unexpectedPages = [...found.keys()].filter(n => !expected.has(n));
        return { derivative: view.identity, pages: results, unexpectedPages,
          state: unexpectedPages.length || results.some(page => page.disposition === 'source-review-required')
            ? 'source-review-required' : 'matches-supplied-inventory' };
      } catch (error) {
        return { derivative: id(artifact?.id) ? artifact.id : null, state: 'rejected', reason: error.message };
      }
    });
    return { source, reference: ref.identity, minConfidence, headings: [...mappings].map(([section, anchors]) => ({
      section, anchors, state: anchors.length > 1 ? 'ambiguous' : 'located' })),
    references: [...references].map(([key, anchors]) => ({ key, anchors })), derivatives: reports };
  });
}

// The link list is a pinned declaration, not proof that the TeX compiled to these PDF bytes.
export function texPdfAnchors(pdfReport, archive, linkArtifact) {
  const tex = pin(archive);
  const { source } = pdfReport;
  need(tex.version === source.version, 'TeX/PDF revision mismatch');
  const link = held(linkArtifact);
  bound(link, source);
  need(link.body.texId === tex.id && link.body.texSha256 === tex.sha256, 'TeX link pin mismatch');
  const inventory = inventoryTex(archive);
  need(inventory.status === 'inventory-only', 'TeX inventory incomplete');
  const locators = pdfReport.derivatives.flatMap(d => (d.pages ?? []).flatMap(p => p.regions));
  return list(link.body.anchors, 1, 32, 'invalid TeX links').map(({ kind, label, member, line, physical, region }) => {
    need(['equation', 'figure'].includes(kind) && id(label), 'invalid TeX/PDF anchor');
    const declared = inventory.findings.find(row => row.member === member && row.line === line &&
      row.kind === (kind === 'figure' ? 'caption' : 'equation'));
    const match = locators.find(row => row.kind === kind && row.at.source.sha256 === source.sha256 &&
      row.at.physical === physical && row.at.region === region);
    need(declared && match, 'unbound TeX/PDF anchor');
    return { kind, label, tex: { ...tex, member, line }, pdf: match.at, state: 'located-not-verified' };
  });
}

export function associationHandoff(snapshot) {
  const { identity, body } = held(snapshot);
  need(body.release === identity.version, 'association release mismatch');
  const seen = new Set();
  const records = list(body.records, 1, 128, 'invalid association set').map(row => {
    const { recordId, factorId, conditionId, evidenceType, outcome } = row;
    need([recordId, factorId, conditionId, evidenceType].every(id) && !seen.has(recordId) &&
      ['reported-association', 'reported-negative', 'source-data-missing'].includes(outcome), 'invalid association record');
    seen.add(recordId);
    return { recordId, factorId, conditionId, evidenceType, outcome, release: body.release };
  });
  return { snapshot: identity, records, causalConclusion: null };
}
