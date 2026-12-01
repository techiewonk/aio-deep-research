// Local replay for the desk-card fixture. Not a general XML or submission validator.
import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const recordDigest = record => digest(JSON.stringify(record));
const xml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const ns = 'http://schemas.openxmlformats.org';
const word = `${ns}/wordprocessingml/2006/main`;
export const run = text => `<w:r><w:t>${xml(text)}</w:t></w:r>`;
export const paragraph = runs => `<w:p>${runs}</w:p>`;
export const citation = code => '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
  `<w:r><w:instrText>${xml(code)}</w:instrText></w:r>` +
  '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' + run(code.slice(9)) +
  '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
export const anchoredComment = text => '<w:commentRangeStart w:id="7"/>' + run(text) +
  '<w:commentRangeEnd w:id="7"/><w:r><w:commentReference w:id="7"/></w:r>';
export const deletion = text => `<w:del w:id="8" w:author="Fixture reviewer"><w:r><w:delText>${xml(text)}</w:delText></w:r></w:del>`;
export const layout = '<w:pPr><w:pStyle w:val="DeskBody"/></w:pPr>';
const commentPart = d => `<w:comments xmlns:w="${word}"><w:comment w:id="7" w:author="Fixture reviewer">${paragraph(run(d.comment))}</w:comment></w:comments>`;
const commentRel = `<Relationship Id="rId7" Type="${ns}/officeDocument/2006/relationships/comments" Target="comments.xml"/>`;

export function deskParts(d) {
  return {
    'word/document.xml': `<w:document xmlns:w="${word}"><w:body>${paragraph(layout + anchoredComment(d.anchor) + deletion(d.deletion) + d.citations.map(citation).join(''))}<w:sectPr/></w:body></w:document>`,
    'word/comments.xml': commentPart(d),
    'word/_rels/document.xml.rels': `<Relationships xmlns="${ns}/package/2006/relationships">${commentRel}<Relationship Id="rId8" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'word/styles.xml': `<w:styles xmlns:w="${word}"><w:style w:type="paragraph" w:styleId="DeskBody"><w:name w:val="Desk Body"/></w:style></w:styles>`,
  };
}

const main = 'word/document.xml';
const once = (value, fragment) => typeof value === 'string' && value.split(fragment).length === 2;

export function reviewHeldEdit(fixture, original, trial, operation) {
  // Select expected protected fragments from the retained source, not the trial.
  const anchor = paragraph(layout + anchoredComment(fixture.anchor) + deletion(fixture.deletion) + fixture.citations.map(citation).join(''));
  if (recordDigest(original) !== recordDigest(deskParts(fixture)) || !once(original[main], anchor)) {
    throw new Error('Unrecognized retained desk-card fixture');
  }
  const insert = operation === 'insert';
  if (!insert && operation !== 'replace-prose') throw new Error('Edit is outside fixture scope');
  const replacement = insert ? anchor + paragraph(run(fixture.addition)) : anchor.replace(anchoredComment(fixture.anchor), anchoredComment(fixture.addition));
  const expected = { ...original, [main]: original[main].replace(anchor, replacement) };
  const defects = [];
  for (const [i, code] of fixture.citations.entries()) {
    if (!once(trial[main], citation(code))) defects.push(`citation-field:${i + 1}`);
  }
  if (!once(trial[main], anchoredComment(insert ? fixture.anchor : fixture.addition))) defects.push('comment-anchor');
  if (trial['word/comments.xml'] !== commentPart(fixture)) defects.push('comment-part');
  if (!once(trial['word/_rels/document.xml.rels'], commentRel)) defects.push('comment-relationship');
  if (!once(trial[main], deletion(fixture.deletion))) defects.push('tracked-deletion');
  if (!once(trial[main], layout) || trial['word/styles.xml'] !== original['word/styles.xml']) defects.push('layout-style');
  const exact = Object.keys(expected).length === Object.keys(trial).length && Object.keys(expected).every(key => expected[key] === trial[key]);
  if (!exact && !defects.length) defects.push('outside-authorized-delta');
  const originalSha256 = recordDigest(original);
  return {
    status: exact ? 'structure-matched-held' : 'replacement-map-only',
    authority: 'original', originalSha256, defects,
    replacementMap: exact ? null : [{
      originalSha256, part: main, anchorSha256: digest(anchor),
      operation: insert ? 'insert-after' : 'replace-prose-at-anchor',
      before: fixture.anchor, text: fixture.addition,
    }],
  };
}

export function reviewPolicy({ venue, policies, uses }) {
  const classifications = uses.map(use => {
    const matches = policies.filter(p => p.venue === venue && p.role === use.role && p.use === use.use);
    const policy = matches.length === 1 ? matches[0] : null;
    const dated = policy && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(policy.checkedOn) &&
      Number.isFinite(Date.parse(policy.checkedOn)) && new Date(policy.checkedOn).toISOString().slice(0, 10) === policy.checkedOn;
    const source = dated && typeof policy.revision === 'string' && policy.revision.trim()
      ? { revision: policy.revision, checkedOn: policy.checkedOn } : null;
    const permitted = source && policy.permission === 'confirmed-allowed';
    const withheld = use.confidential !== false && !permitted;
    const disclosure = use.role === 'author' && use.confidential === false && permitted &&
      typeof policy.location === 'string' && policy.location.trim()
      ? { location: policy.location, text: `AI use: ${use.use}.` } : null;
    return { venue, role: use.role, use: use.use, source,
      status: withheld ? 'withheld-confidential' : permitted ? 'confirmed-allowed' : 'held-unconfirmed', disclosure };
  });
  return { classifications, drafts: classifications.flatMap(row => row.disclosure ? [row.disclosure] : []) };
}

function reviewedResult(manuscript, receipt, manuscriptSha256) {
  const result = manuscript.result;
  const count = manuscript.inventory.filter(card => card === 'red').length;
  return manuscript.inventory.length === 3 && count === 2 && result.text === 'Two of three sample cards are red.' &&
    receipt.manuscriptSha256 === manuscriptSha256 && receipt.outcome === 'matched-in-fixture' &&
    receipt.resultId === result.id && receipt.locator === result.locator && receipt.redCount === count && receipt.total === manuscript.inventory.length
    ? result : null;
}

export function reviewLetter({ manuscript, receipt, seed, previous }) {
  const manuscriptSha256 = recordDigest(manuscript);
  const receiptSha256 = recordDigest(receipt);
  // Seed is the independently selected rehearsal record; never take the expected pins from the receipt.
  const changed = [];
  if (manuscriptSha256 !== seed.manuscriptSha256) changed.push('manuscript');
  if (receiptSha256 !== seed.receiptSha256) changed.push('reproduction');
  if (changed.length) return { status: previous ? 'stale' : 'held-mismatch', changed, draft: null };
  const result = reviewedResult(manuscript, receipt, manuscriptSha256);
  if (!result) return { status: 'held-unverified-result', changed, draft: null };
  return { status: 'held-draft', changed, draft: {
    manuscriptSha256, receiptSha256,
    text: `Fictional local draft — do not send\nTo the ${manuscript.venue} editor\nRe: ${manuscript.title}\n${result.text} (${result.locator}; local fixture reproduction ${receiptSha256})\nData availability declaration: PENDING (not confirmed).`,
  } };
}

export function reviewHighlights({ manuscript, receipt, seed, rule, items }) {
  const manuscriptSha256 = recordDigest(manuscript);
  const result = manuscriptSha256 === seed.manuscriptSha256 && recordDigest(receipt) === seed.receiptSha256
    ? reviewedResult(manuscript, receipt, manuscriptSha256) : null;
  const rows = items.map(({ text, kind, resultId }, i) => {
    const characters = [...text].length;
    const issues = characters > rule.maxCharacters ? ['character-overflow'] : [];
    const supported = result && kind === 'result' && result.id === resultId && result.text === text;
    if (!supported) issues.push(kind === 'novelty' ? 'unsupported-novelty' : 'unsupported-result');
    return { position: i + 1, characters, issues, status: issues.length ? 'rejected' : 'supported-in-fixture' };
  });
  return { required: rule.count, actual: items.length, countMatches: items.length === rule.count, rows };
}
