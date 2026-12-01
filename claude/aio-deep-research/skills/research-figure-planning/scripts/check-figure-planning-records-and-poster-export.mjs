// Offline record checks: findings describe supplied records, not observed renders or approvals.
import { createHash } from 'node:crypto';

function index(rows, key, label) {
  const result = new Map();
  for (const row of rows) {
    const id = key(row);
    if (typeof id !== 'string' || !id.trim() || result.has(id)) throw new Error(`Missing or duplicate ${label}: ${id}`);
    result.set(id, row);
  }
  return result;
}

const sameRelation = (a, b) => a.from === b.from && a.to === b.to && a.kind === b.kind;

export function compareFigurePlans(ledger, options) {
  index(options, o => o.id, 'option ID');
  const accepted = new Map();
  const rows = options.map(option => {
    const { id, layout, ledgerRevision, observation, relationships } = option;
    if (!observation?.issue?.trim() || !observation?.locator?.trim()) throw new Error(`Missing issue or locator: ${id}`);
    if (!['grouped', 'small-multiple'].includes(layout)) throw new Error(`Unknown layout: ${id}`);
    const findings = [];
    if (ledgerRevision !== ledger.revision) findings.push({ code: 'wrong-ledger-revision' });
    for (const relation of relationships) {
      if (!ledger.relationships.some(supported => sameRelation(supported, relation))) findings.push({ code: 'unsupported-relationship', relation });
    }
    // In this bounded comparison the layout is the approach; palette is presentation only.
    if (accepted.has(layout)) findings.push({ code: 'duplicate-approach', duplicateOf: accepted.get(layout) });
    if (!findings.length) accepted.set(layout, id);
    return { id, layout, ledgerRevision, observation, findings };
  });
  return { ledgerRevision: ledger.revision, comparable: accepted.size === 2, rows };
}

export function checkAbstractBrief(abstract, brief) {
  if (brief.abstractRevision !== abstract.revision) throw new Error('Abstract revision mismatch');
  const sentences = index(abstract.sentences, s => s.id, 'sentence ID');
  const panels = index(brief.panels, p => p.id, 'panel ID');
  const bindings = [], findings = [];
  for (const panel of panels.values()) {
    const sentence = sentences.get(panel.sentenceId);
    if (!sentence || panel.quote !== sentence.text || panel.role !== sentence.role) {
      findings.push({ code: 'unbound-panel', panel: panel.id });
    } else {
      bindings.push({ panel: panel.id, role: panel.role, sourceRevision: abstract.revision, sentenceId: sentence.id, quote: sentence.text });
    }
  }
  const bound = new Map(bindings.map(binding => [binding.panel, binding]));
  for (const role of ['method', 'outcome']) {
    if (!bindings.some(binding => binding.role === role)) findings.push({ code: 'missing-role', role });
  }
  for (const arrow of brief.arrows) {
    const from = bound.get(arrow.from), to = bound.get(arrow.to);
    if (!from || !to || !sentences.has(arrow.evidenceSentenceId) || !abstract.relationships.some(relation =>
      sameRelation(relation, { from: from.sentenceId, to: to.sentenceId, kind: arrow.kind }) &&
      relation.evidenceSentenceId === arrow.evidenceSentenceId)) {
      findings.push({ code: 'unsupported-arrow', arrow });
    }
  }
  return { bindings, findings, status: findings.length ? 'blocked-before-render' : 'record-checks-pass' };
}

export function checkConventionReuse(register, drafts) {
  const conventions = index(register.conventions, c => c.id, 'convention ID');
  index(drafts, d => d.revision, 'draft revision');
  const findings = [];
  for (const draft of drafts) {
    for (const use of draft.uses) {
      const approved = conventions.get(use.conventionId);
      const context = { registerRevision: register.revision, draftRevision: draft.revision, locator: use.locator, observed: use.value };
      if (!approved || draft.registerRevision !== register.revision || use.subject !== approved.subject) {
        findings.push({ code: 'unbound-convention', ...context, conventionId: use.conventionId });
        continue;
      }
      if (use.value !== approved.value) {
        const code = approved.rejected?.includes(use.value) ? 'rejected-term' : 'convention-mismatch';
        findings.push({ code, ...context, approved });
      }
    }
  }
  return findings;
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function readingPageDigest(page) {
  const { id, revision, number, role, paperRevision, cue, caption } = page;
  return sha256(JSON.stringify([id, revision, number, role, paperRevision, cue.locator, cue.quote, caption]));
}

export function planReadingPack(paper, review, pages, decisions) {
  if (review.state !== 'reviewed' || review.paperRevision !== paper.revision) throw new Error('No review record for this paper revision');
  const excerpts = index(paper.excerpts, e => e.locator, 'source locator');
  index(pages, p => p.id, 'page ID');
  const numbers = new Set();
  const decisionById = index(decisions, d => d.pageId, 'page decision');
  const planned = [...pages].sort((a, b) => a.number - b.number).map(page => {
    if (!Number.isSafeInteger(page.number) || page.number < 1 || numbers.has(page.number)) throw new Error('Invalid or duplicate page number');
    numbers.add(page.number);
    const excerpt = excerpts.get(page.cue.locator);
    if (!['overview', 'mechanism', 'result', 'detail'].includes(page.role) || page.paperRevision !== paper.revision ||
        !excerpt || !page.cue.quote?.trim() || page.cue.quote !== excerpt.text || !page.caption?.trim()) {
      throw new Error(`Unbound page: ${page.id}`);
    }
    const decision = decisionById.get(page.id);
    const approved = decision?.state === 'approved' && decision.pageSha256 === readingPageDigest(page);
    return { ...page, state: approved ? 'approved-in-record' : 'open' };
  });
  return { paperRevision: paper.revision, reviewRevision: review.revision,
    sequence: planned.filter(page => page.state === 'approved-in-record'), open: planned.filter(page => page.state === 'open') };
}

export function posterExportRechecks(previous, candidate) {
  const pins = ({ master, pdf }) => {
    if (!Buffer.isBuffer(master) || !master.length || !Buffer.isBuffer(pdf) || !pdf.length) throw new Error('Expected nonempty master and export bytes');
    return { sourceSha256: sha256(master), exportSha256: sha256(pdf) };
  };
  const baseline = pins(previous), current = pins(candidate);
  const sourceChanged = baseline.sourceSha256 !== current.sourceSha256;
  const exportChanged = baseline.exportSha256 !== current.exportSha256;
  return { baseline, current, status: sourceChanged && !exportChanged ? 'new-export-required' :
    sourceChanged || exportChanged ? 'rechecks-required' : 'bytes-unchanged',
  pending: sourceChanged || exportChanged ? ['panel-overlap', 'physical-size'] : [] };
}
