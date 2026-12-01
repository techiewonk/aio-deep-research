import { createHash } from 'node:crypto';
import { encode, reviewRetarget } from './check-frozen-candidate-review.mjs';
import { assess } from './check-dated-pdf-preflight.mjs';

// Local bounded fixtures, never a production document, archive or Markdown parser.
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const freeze = data => { const text = encode(data); return { text, sha256: sha(text) }; };
function pinned(record) {
  if (typeof record?.text !== 'string' || Buffer.byteLength(record.text) > 65536 || sha(record.text) !== record.sha256) {
    throw new Error('Mismatched or oversized pinned record');
  }
  const data = JSON.parse(record.text);
  if (!data || typeof data !== 'object' || Array.isArray(data) || encode(data) !== record.text) throw new Error('Expected a canonical record');
  return data;
}
function index(rows) {
  const byId = new Map();
  for (const row of rows) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(row.id) || byId.has(row.id)) throw new Error('Invalid or duplicate fixture ID');
    byId.set(row.id, row);
  }
  return byId;
}
const issue = (code, ...locations) => ({ code, locations });
const relativeFile = name => typeof name === 'string' && name.length <= 100 &&
  /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.[a-z0-9]+$/.test(name);

export function reconcileReplication({ report, manifest, plan, deviations, rerun, files }) {
  const { cited } = pinned(report);
  const { inputs, results, entry } = pinned(manifest);
  const { criteria } = pinned(plan);
  const log = pinned(deviations);
  const run = pinned(rerun);
  const findings = [];
  const crosswalk = index(results);
  const citations = index(cited);
  const observed = index(run.receipts);
  const currentRun = run.manifestSha256 === manifest.sha256 && run.entry === entry && run.clean === true;
  if (!currentRun) findings.push(issue('rerun-not-current', 'package#/entry', 'rerun#/manifestSha256'));
  for (const [i, path] of inputs.entries()) {
    if (!relativeFile(path)) findings.push(issue('nonrelocatable-input', `package#/inputs/${i}`));
    else if (!Object.hasOwn(files, path)) findings.push(issue('missing-input', `package#/inputs/${i}`, path));
  }
  // Report references and delivered results both have to resolve through the crosswalk.
  for (const id of citations.keys()) {
    if (!crosswalk.has(id)) findings.push(issue('missing-crosswalk', `report#${id}`, `package#/results/${id}`));
  }
  const paths = new Set(results.map(row => row.path));
  for (const path of Object.keys(files)) {
    if (path.startsWith('results/') && !paths.has(path)) findings.push(issue('unmapped-delivered-result', path, 'package#/results'));
  }
  for (const row of results) {
    const receipt = observed.get(row.id);
    const ref = citations.get(row.id);
    const locators = [...(ref ? [`report#${row.id}`] : []), `package#/results/${row.id}`, row.path];
    const delivered = relativeFile(row.path) && Object.hasOwn(files, row.path) ? sha(files[row.path]) : null;
    if (!delivered || delivered !== row.sha256 || (ref && ref.sha256 !== delivered)) {
      findings.push(issue('report-package-mismatch', ...locators));
    }
    if (!receipt) findings.push(issue('missing-output-receipt', ...locators, `rerun#/receipts/${row.id}`));
    else if (!currentRun || receipt.result !== 'passed' || receipt.outputSha256 !== delivered || !delivered) {
      findings.push(issue('output-not-reproduced', ...locators, `rerun#/receipts/${row.id}`));
    }
  }
  for (const id of observed.keys()) {
    if (!crosswalk.has(id)) findings.push(issue('unexpected-output-receipt', `rerun#/receipts/${id}`, 'package#/results'));
  }
  const changes = index(log.entries);
  if (log.planSha256 !== plan.sha256) findings.push(issue('stale-deviation-log', 'plan#/criteria', 'deviations#/planSha256'));
  for (const [id, criterion] of index(criteria)) {
    const delivered = crosswalk.get(criterion.resultId);
    const change = changes.get(id);
    if (!delivered || !criterion.expectedSha256) {
      findings.push(issue('unresolved-plan-link', `plan#/criteria/${id}`, `package#/results/${criterion.resultId}`));
    } else if (delivered.sha256 !== criterion.expectedSha256 &&
      !(log.planSha256 === plan.sha256 && change?.outputSha256 === delivered.sha256 && typeof change.reason === 'string' && change.reason.trim())) {
      findings.push(issue('missing-deviation', `report#${criterion.resultId}`, `package#/results/${criterion.resultId}`,
        `plan#/criteria/${id}`, `deviations#/entries/${id}`));
    }
  }
  return { status: findings.length ? 'blocked' : 'recorded-evidence-current', findings,
    reportSha256: report.sha256, manifestSha256: manifest.sha256, planSha256: plan.sha256, rerunSha256: rerun.sha256 };
}

export function venueChecks({ policy, candidate, replication, registration, declarations }) {
  const terms = pinned(policy);
  const paper = pinned(candidate);
  const packageRecord = pinned(replication);
  const disclosures = index(pinned(declarations).entries);
  const findings = [];
  if (paper.replicationSha256 !== replication.sha256 || packageRecord.revision !== paper.revision) {
    findings.push(issue('stale-replication-manifest', 'candidate#/replicationSha256', 'replication#/revision'));
  }
  const registrationRequired = paper.design === terms.preregisterDesign;
  const registered = registration ? pinned(registration) : null;
  if (registrationRequired && (!registered || registered.planSha256 !== paper.planSha256 || registered.design !== paper.design)) {
    findings.push(issue('preregistration-evidence-missing', 'policy#/preregisterDesign', 'candidate#/planSha256'));
  }
  const inventory = [...index(paper.artifacts).values()].map(artifact => {
    const declaration = disclosures.get(artifact.id);
    const loc = `disclosures#/entries/${artifact.id}`;
    if (!declaration) findings.push(issue('disclosure-missing', loc));
    else {
      if (declaration.artifactSha256 !== artifact.sha256) findings.push(issue('disclosure-artifact-stale', loc, `candidate#/artifacts/${artifact.id}`));
      if (declaration.policySha256 !== policy.sha256 || !terms.disclosureFields.every(field =>
        Object.hasOwn(declaration, field) && typeof declaration[field] === 'string' && declaration[field].trim())) {
        findings.push(issue('disclosure-policy-check-open', loc, 'policy#/disclosureFields'));
      }
      if (declaration.owner !== paper.owner) findings.push(issue('owner-scope-mismatch', loc, 'candidate#/owner'));
    }
    return { id: artifact.id, owner: paper.owner, priorDecision: declaration ? {
      owner: declaration.owner, artifactSha256: declaration.artifactSha256, policySha256: declaration.policySha256,
      decision: declaration.decision,
    } : null };
  });
  return { status: findings.length ? 'blocked' : 'pending-owner-review', findings, registrationRequired,
    inventory, policySha256: policy.sha256, candidateSha256: candidate.sha256, policyDate: terms.dated, ownerAction: 'not-performed' };
}

export function retarget({ prior, proposal, policy, priorFiles, proposedFiles }) {
  const { title, acknowledgment, body, fields, disclosures } = pinned(proposal);
  const before = pinned(prior);
  const terms = pinned(policy);
  // Reuse established protection of the bounded substantive manuscript fields.
  const scope = reviewRetarget(freeze(before.fields), freeze(fields));
  const changes = scope.forbidden.map(field => issue('reopen-substantive-review', `prior#/fields/${field}`, `proposal#/fields/${field}`));
  for (const path of terms.protectedFiles) {
    if (!relativeFile(path) || !Object.hasOwn(priorFiles, path) || !Object.hasOwn(proposedFiles, path) ||
        sha(priorFiles[path]) !== sha(proposedFiles[path])) changes.push(issue('reopen-artifact-review', path));
  }
  if (terms.blind && acknowledgment.toLowerCase().includes(terms.identifyingPhrase.toLowerCase())) {
    changes.push(issue('identifying-acknowledgment', 'proposal#/acknowledgment', 'policy#/identifyingPhrase'));
  }
  const actions = [];
  if (body.trim().split(/\s+/).filter(Boolean).length > terms.maxWords) actions.push(issue('shorten-body', 'proposal#/body', 'policy#/maxWords'));
  for (const field of terms.disclosureFields) {
    if (!Object.hasOwn(disclosures, field) || !disclosures[field]?.trim()) actions.push(issue('record-new-disclosure', `proposal#/disclosures/${field}`));
  }
  return { priorSha256: prior.sha256, proposalSha256: proposal.sha256, policySha256: policy.sha256,
    changes, actions, status: changes.length || actions.length ? 'blocked' : 'pending-owner-review',
    letter: `Held draft only\nTo ${terms.venue}: Please consider ${title}. Editorial review and outcome are undetermined.\n` };
}

export function stageTemplate(manifest, source, stage) {
  const { files } = pinned(manifest);
  const findings = [];
  for (const { name, sha256 } of files) {
    if (!relativeFile(name)) throw new Error('Expected a fixture relative path');
    if (!Object.hasOwn(source, name) || sha(source[name]) !== sha256) findings.push(issue('source-pin-mismatch', name));
    if (!Object.hasOwn(stage, name)) findings.push(issue('missing-staged-dependency', name));
    else if (sha(stage[name]) !== sha256) findings.push(issue('staged-dependency-changed', name));
  }
  return { findings, templateSha256: manifest.sha256, compile: 'not-run' };
}

const boundedAscii = text => {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 65536 || /[^\x20-\x7e\n]/.test(text)) throw new Error('Outside the bounded ASCII fixture format');
  return text;
};
const lines = source => boundedAscii(source).split('\n');
export function inspectMarkdown(source) {
  const rows = lines(source);
  const slugs = new Set(rows.flatMap(line => /^#{1,6} ([a-z0-9 -]+)$/i.test(line) ? [line.replace(/^#+ /, '').toLowerCase().replaceAll(' ', '-')] : []));
  const findings = [];
  let heading = 0;
  for (const [i, line] of rows.entries()) {
    const loc = `source.md:${i + 1}`;
    const next = /^(#{1,6}) /.exec(line)?.[1].length;
    if (next) {
      if (next > heading + 1) findings.push(issue('skipped-heading-level', loc));
      heading = next;
    }
    if (/!\[\s*\]\([^)]+\)/.test(line)) findings.push(issue('blank-alt-text', loc));
    for (const [, slug] of line.matchAll(/\]\(#([a-z0-9-]+)\)/g)) {
      if (!slugs.has(slug)) findings.push(issue('broken-local-fragment', loc, `#${slug}`));
    }
  }
  return findings;
}

// Two deliberately small serialization backends for the same Markdown subset.
export const converterVersion = 'lantern-fixture-converter/1';
const escapeHtml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function convertFixture(source, bibliography, format) {
  const refs = pinned(bibliography);
  const outputLines = lines(source).filter(Boolean).map(line => line
    .replace(/\[@([a-z0-9-]+)\]/g, (_, key) => Object.hasOwn(refs, key) ? `[${refs[key]}]` : '[??]'));
  if (format === 'html') {
    const output = outputLines.map(line => {
      const heading = /^(#{1,6}) ([a-z0-9 -]+)$/i.exec(line);
      if (heading) return `<h${heading[1].length} id="${heading[2].toLowerCase().replaceAll(' ', '-')}">${heading[2]}</h${heading[1].length}>`;
      const content = escapeHtml(line)
        .replace(/!\[([a-z0-9 -]*)\]\(([a-z0-9./-]+)\)/gi, '<img alt="$1" src="$2">')
        .replace(/\[([a-z0-9 -]+)\]\(#([a-z0-9-]+)\)/gi, '<a href="#$2">$1</a>');
      return `<p>${content}</p>`;
    });
    return `<!doctype html>\n<meta charset="utf-8">\n${output.join('\n')}\n`;
  }
  if (format !== 'pdf') throw new Error('Unknown fixture output format');
  const text = outputLines.map(line => line.replace(/^#{1,6} /, '').replace(/\[([a-z0-9 -]+)\]\(#([a-z0-9-]+)\)/gi, '$1 [$2]'));
  return makeFixturePdf([text]);
}

// Generate a real, uncompressed PDF with a sparse feature set. The parser below
// only accepts this writer's layout and never extracts embedded-file streams.
export function makeFixturePdf(pages, { title = 'Tray audit', author = '', x = 40, attachment = false } = {}) {
  const literal = text => {
    if (!/^[ -~]*$/.test(text) || /[()\\]/.test(text)) throw new Error('Unsupported fixture PDF literal');
    return `(${text})`;
  };
  if (!pages.length || pages.length > 8 || !Number.isInteger(x) || x < 0 || x > 300) throw new Error('Unsupported fixture page geometry');
  const kids = pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ');
  const embedded = 5 + 2 * pages.length;
  const names = attachment ? ` /Names << /EmbeddedFiles << /Names [(note.txt) << /Type /Filespec /F (note.txt) /EF << /F ${embedded} 0 R >> >>] >> >>` : '';
  const objects = [`<< /Type /Catalog /Pages 2 0 R${names} >>`, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Title ${literal(title)} /Author ${literal(author)} >>`];
  pages.forEach((page, i) => {
    if (page.length > 12) throw new Error('Too many fixture lines');
    const stream = page.map((text, j) => `BT /F1 12 Tf ${x} ${168 - 12 * j} Td ${literal(text)} Tj ET\n`).join('');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });
  if (attachment) objects.push('<< /Type /EmbeddedFile /Length 5 >>\nstream\nnote\nendstream');
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const start = pdf.length;
  return `${pdf}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${start}\n%%EOF\n`;
}

export function inspectFixturePdf(pdf) {
  // Hash the whole file, but only read object slices needed for these checks.
  if (typeof pdf !== 'string' || Buffer.byteLength(pdf) > 65536 || !pdf.startsWith('%PDF-1.4\n')) throw new Error('Not a bounded fixture PDF');
  const start = Number(/\nstartxref\n(\d+)\n%%EOF\n$/.exec(pdf)?.[1]);
  const xref = pdf.slice(start).split('\n');
  const n = Number(/^0 (\d+)$/.exec(xref[1])?.[1]);
  if (xref[0] !== 'xref' || !(n >= 7 && n <= 22) || xref[2] !== '0000000000 65535 f ' ||
      xref[n + 2] !== 'trailer' || xref[n + 3] !== `<< /Size ${n} /Root 1 0 R /Info 4 0 R >>`) throw new Error('Unsupported fixture xref');
  const offsets = xref.slice(3, n + 2).map(row => Number(/^(\d{10}) 00000 n $/.exec(row)?.[1]));
  if (offsets.some((offset, i) => !Number.isInteger(offset) || offset < 9 || offset >= (offsets[i + 1] ?? start))) throw new Error('Invalid fixture offsets');
  const object = id => {
    const text = boundedAscii(pdf.slice(offsets[id - 1], offsets[id] ?? start));
    const prefix = `${id} 0 obj\n`;
    if (!text.startsWith(prefix) || !text.endsWith('\nendobj\n')) throw new Error('Invalid fixture object');
    return text.slice(prefix.length, -8);
  };
  const catalog = /^<< \/Type \/Catalog \/Pages 2 0 R( \/Names << \/EmbeddedFiles << \/Names \[\(note\.txt\) << \/Type \/Filespec \/F \(note\.txt\) \/EF << \/F (\d+) 0 R >> >>\] >> >>)? >>$/.exec(object(1));
  const tree = /^<< \/Type \/Pages \/Kids \[((?:\d+ 0 R ?)+)\] \/Count (\d+) >>$/.exec(object(2));
  const meta = /^<< \/Title \(([^()]*)\) \/Author \(([^()]*)\) >>$/.exec(object(4));
  if (!catalog || !tree || !meta || object(3) !== '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>') throw new Error('Unsupported fixture PDF dictionaries');
  const ids = [...tree[1].matchAll(/(\d+) 0 R/g)].map(match => Number(match[1]));
  if (ids.length !== Number(tree[2]) || ids.some((id, i) => id !== 5 + i * 2) ||
      n !== 5 + ids.length * 2 + Number(Boolean(catalog[2])) || (catalog[2] && Number(catalog[2]) !== n - 1)) throw new Error('Unsupported fixture page tree');
  const draw = ids.map(id => {
    if (object(id) !== `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`) throw new Error('Unsupported fixture page');
    const stream = /^<< \/Length (\d+) >>\nstream\n([\s\S]*)endstream$/.exec(object(id + 1));
    if (!stream || stream[2].length !== Number(stream[1]) || (stream[2] && !stream[2].endsWith('\n'))) throw new Error('Invalid fixture content stream');
    return stream[2].split('\n').slice(0, -1).map(line => {
      const match = /^BT \/F1 12 Tf (\d+) (\d+) Td \(([^()]*)\) Tj ET$/.exec(line);
      if (!match) throw new Error('Unsupported fixture text operator');
      return { x: Number(match[1]), y: Number(match[2]), text: match[3] };
    });
  });
  return { candidateSha256: sha(pdf), title: meta[1], author: meta[2], attachmentPresent: Boolean(catalog[2]),
    attachmentsOpened: false, fonts: [{ name: 'Helvetica', embedded: false }], draw };
}

export function pdfPreflight(pdf, { policy, template, expectedTitle }) {
  const terms = pinned(policy);
  pinned(template);
  const observed = inspectFixturePdf(pdf);
  const pages = observed.draw.map(page => page.map(row => row.text).join('\n'));
  // Adapt the existing exact trailing-page gate to the fictional reference-page term.
  const referenceExempt = typeof terms.exemptReferenceText === 'string' && pages.at(-1) === terms.exemptReferenceText;
  const policyPages = referenceExempt ? [...pages.slice(0, -1), 'Appendix note.'] : pages;
  const { findings, countedPages } = assess({ ...terms, appendixExempt: referenceExempt }, {
    ...observed, pages: policyPages, kind: 'paper', templateSha256: template.sha256,
  });
  if (observed.title !== expectedTitle) findings.push('title-mismatch');
  if (observed.attachmentPresent) findings.push('embedded-attachment-present');
  observed.draw.forEach((page, i) => {
    if (page.some(row => row.x < terms.minLeftPt)) findings.push(`left-margin:page-${i + 1}`);
  });
  return { ...observed, measuredPages: pages.length, countedPages, findings, policySha256: policy.sha256,
    templateSha256: template.sha256, visualReview: 'not-run' };
}

export function renderReceipt({ source, bibliography, output, format, expected, previous }) {
  const sourceSha256 = sha(source);
  pinned(bibliography);
  const outputSha256 = sha(output);
  let located;
  if (format === 'html') {
    const html = lines(output);
    located = html.map((text, i) => ({ text, locator: `html:${i + 1}` }));
  } else if (format === 'pdf') {
    located = inspectFixturePdf(output).draw.flatMap((page, i) => page.map((row, j) => ({ ...row, locator: `pdf:page-${i + 1}/text-${j + 1}` })));
  } else throw new Error('Unknown fixture output format');
  const findings = located.filter(row => row.text.includes('[??]')).map(row => issue('unresolved-numeric-reference', row.locator));
  if (format === 'html') {
    const targets = new Set(located.flatMap(row => [...row.text.matchAll(/\bid="([a-z0-9-]+)"/g)].map(match => match[1])));
    for (const row of located) {
      for (const [, slug] of row.text.matchAll(/\bhref="#([a-z0-9-]+)"/g)) {
        if (!targets.has(slug)) findings.push(issue('unresolved-html-fragment', row.locator, `#${slug}`));
      }
    }
  }
  for (const { id, token, sourceLine } of expected) {
    if (!located.some(row => row.text.includes(token))) findings.push(issue('reference-not-in-output', `${format}#${id}`, `source.md:${sourceLine}`));
  }
  if (previous && (previous.sourceSha256 !== sourceSha256 || previous.bibliographySha256 !== bibliography.sha256) &&
      previous.outputSha256 === outputSha256) findings.push(issue('render-input-stale', `${format}#${outputSha256}`, 'bibliography'));
  return { format, sourceSha256, bibliographySha256: bibliography.sha256, outputSha256, converterVersion, findings,
    visualReview: 'not-run', accessibilityReview: 'not-run' };
}

export function checkHeldHtml(html, pagePlan, assets) {
  const { figure, formula, privateMarker } = pinned(pagePlan);
  const htmlLines = lines(html);
  const findings = [];
  const locator = (index, fallback) => index === -1 ? fallback : `candidate.html:${index + 1}`;
  const figureLine = htmlLines.findIndex(line => line.includes(`<img alt="Tray tiles" src="${figure}">`));
  if (!relativeFile(figure) || figureLine === -1 || !Object.hasOwn(assets, figure)) {
    findings.push(issue('missing-figure', locator(figureLine, 'candidate.html#figure'), figure));
  }
  const formulaLine = htmlLines.findIndex(line => line.includes('id="formula"'));
  if (formulaLine === -1 || !htmlLines[formulaLine].includes(`<span id="formula">${escapeHtml(formula)}</span>`)) {
    findings.push(issue('formula-text-mismatch', locator(formulaLine, 'candidate.html#formula')));
  }
  htmlLines.forEach((line, i) => { if (line.includes(privateMarker)) findings.push(issue('private-fixture-path', `candidate.html:${i + 1}`)); });
  return { findings, candidateSha256: sha(html), policySha256: pagePlan.sha256,
    status: findings.length ? 'blocked' : 'visual-review-required', visualReview: 'not-run' };
}
