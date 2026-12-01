import { createHash } from 'node:crypto';

const sha256 = text => createHash('sha256').update(text).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
const duplicates = ids => [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
const unique = rows => duplicates(rows.map(row => row.id)).length === 0;
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function objectCrosswalk(objects, statements) {
  const issues = [];
  if (!unique(objects)) issues.push({ code: 'duplicate-object-id' });
  for (const row of objects) {
    for (const field of ['id', 'format', 'reuseTerm', 'accessRoute', 'citation', 'file']) {
      if (!text(row[field])) issues.push({ code: 'missing-object-field', id: row.id, field });
    }
    if (!['public', 'controlled'].includes(row.access)) issues.push({ code: 'unknown-access', id: row.id });
  }
  const mentioned = new Set();
  for (const claim of statements) {
    const matches = objects.filter(row => row.id === claim.id);
    if (matches.length !== 1) {
      issues.push({ code: 'unmatched-manuscript-object', id: claim.id });
      continue;
    }
    mentioned.add(claim.id);
    const object = matches[0];
    if (claim.unrestricted === true && object.access !== 'public') {
      issues.push({ code: 'false-unrestricted-claim', id: claim.id });
    }
    for (const field of ['format', 'reuseTerm', 'accessRoute']) {
      if (claim[field] !== object[field]) issues.push({ code: 'manuscript-field-mismatch', id: claim.id, field });
    }
  }
  for (const { id } of objects) if (!mentioned.has(id)) issues.push({ code: 'missing-manuscript-object', id });
  return { objects: objects.map(row => ({ ...row })), issues };
}

function archivalReview({ versions, candidate, rights, asOf, recordLink, receipts, lookups }) {
  if (!day(asOf) || !unique(versions) || versions.filter(row => row.id === candidate).length !== 1 ||
    rights.some(row => !day(row.effective) || !versions.some(version => version.id === row.version))) {
    throw new TypeError('Expected distinct versions, an exact candidate, and dated version-bound restrictions.');
  }
  const holds = versions.flatMap(({ id, license }) => rights
    .filter(row => row.version === id && row.effective <= asOf && row.requiredLicense !== license)
    .map(({ ref, effective, requiredLicense }) => ({ version: id, ref, effective, proposedLicense: license, requiredLicense })));
  const relationship = recordLink?.version === candidate && text(recordLink.recordId) ?
    { from: candidate, relation: 'has-version-of-record', to: recordLink.recordId } : null;
  const citations = lookups.map(query => {
    const { snapshot, revision, directory, path } = query;
    const result = { snapshot, revision, directory, path };
    if (![snapshot, revision, directory, path].every(text)) return { ...result, status: 'unresolved' };
    const bySnapshotPath = receipts.filter(row => row.snapshot === snapshot && row.path === path);
    if (bySnapshotPath.length !== 1 || !text(bySnapshotPath[0].revision) || !text(bySnapshotPath[0].directory)) {
      return { ...result, status: 'unresolved' };
    }
    const evidence = bySnapshotPath[0];
    return { ...result, status: evidence.revision === revision && evidence.directory === directory ?
      'matches-recorded-receipt' : 'rejected-binding' };
  });
  return { versions: versions.map(row => ({ ...row })), candidate, holds, relationship, citations };
}

function notebookReview({ pages, attachments }) {
  const pageVersions = pages.map(({ id, revision }) => ({ id, revision }));
  const duplicateIds = { pages: duplicates(pages.map(row => row.id)), attachments: duplicates(attachments.map(row => row.id)) };
  const missing = [], stale = [], referenced = new Set();
  for (const page of pages) for (const link of page.links) {
    const trace = { page: page.id, pageRevision: page.revision, attachment: link.id, expectedRevision: link.revision };
    const matches = attachments.filter(row => row.id === link.id);
    if (matches.length === 0) missing.push(trace);
    referenced.add(link.id);
    if (matches.length !== 1) continue;
    if (matches[0].revision !== link.revision) stale.push({ ...trace, foundRevision: matches[0].revision });
  }
  const orphan = attachments.filter(row => !referenced.has(row.id))
    .map(({ id, revision }) => ({ id, revision }));
  const incomplete = !pages.length || [...pages, ...attachments].some(row => !text(row.id) || !text(row.revision)) ||
    [duplicateIds.pages, duplicateIds.attachments, missing, stale, orphan].some(rows => rows.length > 0);
  return { status: incomplete ? 'incomplete' : 'matches-local-inventory', pageVersions, duplicateIds, missing, stale, orphan };
}

function stageHandoff({ stage1, stage2, inventory }, objects) {
  const issues = [];
  const deviations = [], citations = [];
  const inventoryReady = inventory.kind === 'synthetic-release-inventory-receipt' && inventory.schemaVersion === 1 &&
    inventory.status === 'local-inventory-verified' && inventory.depositStatus === 'pending' &&
    inventory.releaseRevision === stage2.revision && inventory.issues.length === 0;
  if (!inventoryReady) issues.push('inventory-not-verified-for-stage2');
  if (stage1.status !== 'in-principle-accepted' || !text(stage1.id) || !text(stage1.acceptanceRef) ||
    !text(stage1.plan) || sha256(stage1.plan) !== stage1.digest) issues.push('stage1-not-frozen');
  for (const deviation of stage2.deviations) {
    if (issues.includes('stage1-not-frozen') || deviation.planId !== stage1.id || deviation.planDigest !== stage1.digest ||
      !text(deviation.id) || !text(deviation.detail)) issues.push('unbound-deviation');
    else deviations.push({ ...deviation });
  }
  const payload = [], excluded = [];
  for (const row of objects) {
    if (row.access === 'controlled') {
      excluded.push(row.id);
      const verification = inventory.exclusions.filter(file => file.name === row.file && file.version === row.version);
      if (verification.length !== 1 || verification[0].accessStatus !== 'restricted' ||
        inventory.verified.some(file => file.name === row.file)) issues.push('controlled-exclusion-not-confirmed');
    } else if (inventoryReady && row.access === 'public' && inventory.verified.filter(file =>
      file.name === row.file && file.version === row.version && file.accessStatus === 'allowed').length === 1 &&
      !inventory.exclusions.some(file => file.name === row.file)) payload.push(row.file);
    else issues.push('object-not-cleared-for-payload');
    if (row.metadataApproved === true && [row.citation, row.accessRoute, row.format, row.reuseTerm].every(text)) {
      const { id, version, citation, accessRoute, format, reuseTerm } = row;
      citations.push({ id, version, citation, accessRoute, format, reuseTerm });
    } else issues.push('metadata-not-cleared');
  }
  if (!payload.includes(stage2.reproduceFrom)) issues.push('missing-verified-entrypoint');
  const ready = issues.length === 0;
  return {
    status: ready ? 'local-readme-draft' : 'held', issues, payload: ready ? payload : [], excluded, citations, deviations,
    readme: ready ? [
      '# Local deposit handoff — pending', '',
      `Stage 1 (frozen): ${stage1.id} (${stage1.digest}); recorded acceptance: ${stage1.acceptanceRef}`,
      `Stage 2: ${stage2.revision}`, '', '## Deviations',
      ...deviations.map(row => `- ${row.id} (${row.planId} at ${row.planDigest}): ${row.detail}`),
      '', '## Object metadata and access',
      ...citations.map(row => `- ${row.id} ${row.version}: ${row.citation}; format: ${row.format}; license/reuse: ${row.reuseTerm}; access: ${row.accessRoute}`),
      '', `Reproduce from: ${stage2.reproduceFrom}`, '',
    ].join('\n') : null,
  };
}

function releaseMetadata({ canonical, preprint, final, abstract, abstractSha256, terms, manifest, jsonLd }) {
  const issues = [];
  if (final.indexed === true && text(final.url) && canonical === preprint && canonical !== final.url) {
    issues.push({ code: 'stale-canonical-target', found: canonical, expected: final.url });
  }
  // Literal whole-term evidence in the pinned abstract; not vocabulary validation or semantic indexing.
  const tokens = value => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!text(abstract) || sha256(abstract) !== abstractSha256) issues.push({ code: 'abstract-not-pinned' });
  else {
    const words = tokens(abstract);
    for (const term of terms) {
      const pattern = tokens(term);
      if (!pattern.length || !words.some((_, index) => pattern.every((word, offset) => words[index + offset] === word))) {
        issues.push({ code: 'unsupported-indexing-term', term });
      }
    }
  }
  if (jsonLd['@context'] !== 'https://schema.org' || jsonLd['@type'] !== 'Dataset') issues.push({ code: 'wrong-dataset-shape' });
  if (!text(manifest.versionDoi) || jsonLd.identifier !== manifest.versionDoi) {
    issues.push({ code: 'version-doi-mismatch', found: jsonLd.identifier, expected: manifest.versionDoi });
  }
  if (!text(manifest.version) || jsonLd.version !== manifest.version) issues.push({ code: 'dataset-version-mismatch' });
  if (!text(jsonLd.license)) issues.push({ code: 'missing-license' });
  else if (jsonLd.license !== manifest.license) issues.push({ code: 'license-mismatch' });
  return { issues, publicationStatus: 'unverified', indexingStatus: 'unverified' };
}

// Deliberately narrow reader for supplied, unpacked synthetic workbook XML parts.
// Handles only unprefixed elements and literal attributes needed for the review.
function xmlElements(xml, root) {
  if (typeof xml !== 'string' || xml.length > 64 * 1024) throw new TypeError('Expected bounded workbook XML text.');
  xml = xml.trim().replace(/^<\?xml [^<>]*\?>\s*/, '');
  const elements = [], stack = [];
  const lex = /[^<]+|<!--[\s\S]*?-->|<\/?[A-Za-z_][\w.:-]*(?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*\s*\/?>/gy;
  let index = 0, roots = 0;
  while (index < xml.length) {
    const match = lex.exec(xml);
    if (!match) throw new TypeError('Unsupported workbook XML.');
    const token = match[0];
    index = lex.lastIndex;
    if (token.startsWith('<!--')) continue;
    if (!token.startsWith('<')) {
      if (!stack.length && token.trim()) throw new TypeError('Text outside workbook root.');
      continue;
    }
    const name = /^<\/?([\w.:-]+)/.exec(token)[1];
    if (token.startsWith('</')) {
      if (token !== `</${name}>` || stack.pop() !== name) throw new TypeError('Unbalanced workbook XML.');
      continue;
    }
    if (!stack.length && (++roots !== 1 || name !== root)) throw new TypeError('Wrong workbook XML root.');
    const attributes = new Map();
    for (const [, key, doubleQuoted, singleQuoted] of token.matchAll(/\s+([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      if (attributes.has(key)) throw new TypeError('Duplicate workbook attribute.');
      attributes.set(key, doubleQuoted ?? singleQuoted);
    }
    elements.push({ name, parent: stack.at(-1), attributes });
    if (!token.endsWith('/>')) stack.push(name);
  }
  if (stack.length || roots !== 1) throw new TypeError('Incomplete workbook XML.');
  return elements;
}

function workbookReview({ workbook, worksheets, externalLinkRelationships }) {
  const select = (elements, parent, name) => elements.filter(node => node.parent === parent && node.name === name)
    .map(node => node.attributes);
  const book = xmlElements(workbook, 'workbook');
  const sheets = select(book, 'sheets', 'sheet');
  const refs = select(book, 'externalReferences', 'externalReference');
  if (!sheets.length || sheets.some(row => !text(row.get('r:id')) || !text(row.get('name'))) ||
    duplicates(sheets.map(row => row.get('r:id'))).length || refs.some(row => !text(row.get('r:id'))) ||
    duplicates(refs.map(row => row.get('r:id'))).length || sheets.length !== Object.keys(worksheets).length ||
    refs.length !== Object.keys(externalLinkRelationships).length) throw new TypeError('Unmatched workbook part inventory.');
  const part = (parts, id) => {
    if (!Object.hasOwn(parts, id)) throw new TypeError('Missing workbook XML part.');
    return parts[id];
  };
  return {
    status: 'static-disclosure-inventory',
    hiddenSheets: sheets.filter(row => ['hidden', 'veryHidden'].includes(row.get('state')))
      .map(row => ({ name: row.get('name'), state: row.get('state') })),
    definedNames: select(book, 'definedNames', 'definedName').map(row => row.get('name')),
    validations: sheets.flatMap(row => select(xmlElements(part(worksheets, row.get('r:id')), 'worksheet'),
      'dataValidations', 'dataValidation').map(rule => ({ sheet: row.get('name'), range: rule.get('sqref'), type: rule.get('type') }))),
    externalLinks: refs.flatMap(row => {
      const relationships = select(xmlElements(part(externalLinkRelationships, row.get('r:id')), 'Relationships'),
        'Relationships', 'Relationship').filter(rel => rel.get('TargetMode') === 'External' &&
          rel.get('Type')?.endsWith('/externalLinkPath') && text(rel.get('Target')));
      if (!relationships.length) throw new TypeError('Missing recorded external link target.');
      return relationships.map(rel => rel.get('Target'));
    }),
  };
}

export function reviewSyntheticDeposit(packet) {
  if (packet?.kind !== 'synthetic-deposit-review' || packet.schemaVersion !== 1) throw new TypeError('Expected synthetic deposit review v1.');
  return {
    kind: 'synthetic-deposit-review-receipt', schemaVersion: 1, depositStatus: 'pending',
    fair: objectCrosswalk(packet.objects, packet.manuscript),
    archive: archivalReview(packet.archive), notebook: notebookReview(packet.notebook),
    stages: stageHandoff(packet.stages, packet.objects), metadata: releaseMetadata(packet.metadata),
    workbook: workbookReview(packet.workbook),
  };
}
