import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

// Pure companions to the owner's recorded build/worklist checks; no I/O or native tools.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 8192;
const line = value => text(value) && !/[\x00-\x1f\x7f\u2028\u2029]/u.test(value);
const token = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const bytes = value => Buffer.isBuffer(value) && value.length > 0 && value.length <= 8 * 1024 * 1024;
const rows = value => Array.isArray(value) && value.length <= 64;
const requireThat = (ok, reason) => { if (!ok) throw new TypeError(reason); };
const unique = values => new Set(values).size === values.length;

function readPackage(raw) {
  requireThat(bytes(raw) && raw.length <= 65_536, 'Expected a bounded manuscript record');
  const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw);
  const record = JSON.parse(decoded);
  requireThat(decoded === `${JSON.stringify(record, null, 2)}\n` && record?.schemaVersion === 1 &&
    line(record.title) && text(record.bibliography) && text(record.results) && typeof record.acknowledgment === 'string' &&
    rows(record.sections) && record.sections.length > 0 && record.sections.every(section =>
      token(section?.id) && token(section.label) && text(section.body) && rows(section.numberedRefs) &&
      section.numberedRefs.every(ref => token(ref?.target) && Number.isInteger(ref.number) && ref.number > 0)) &&
    unique(record.sections.map(section => section.id)) && unique(record.sections.map(section => section.label)),
  'Invalid manuscript record');
  return record;
}

// A line-level editorial rehearsal, not a portal-ready letter or a review of the underlying evidence.
export function reviewRetarget({ retainedBytes, retainedSha256, proposalBytes, plan }) {
  requireThat(bytes(retainedBytes) && digest(retainedSha256) && sha(retainedBytes) === retainedSha256,
    'Prior package does not match retained pin');
  const prior = readPackage(retainedBytes);
  const proposal = readPackage(proposalBytes);
  requireThat(plan && line(plan.title) && line(plan.editorRole) && line(plan.venue) && line(plan.fit) &&
    line(plan.contribution) && line(plan.pendingDeclaration) && token(plan.approvalOwner) && rows(plan.priorConcerns) &&
    plan.priorConcerns.every(line) && rows(plan.sectionOrder) && plan.sectionOrder.length === prior.sections.length &&
    unique(plan.sectionOrder) && plan.sectionOrder.every(id => prior.sections.some(section => section.id === id)) &&
    typeof plan.blind === 'boolean' && line(plan.identifyingMarker) && Number.isSafeInteger(plan.maxPages) && plan.maxPages > 0,
  'Invalid retarget plan');
  const staged = { ...prior, title: plan.title, sections: plan.sectionOrder.map(id => prior.sections.find(s => s.id === id)) };
  const stagedBytes = Buffer.from(`${JSON.stringify(staged, null, 2)}\n`);
  const blockers = [];
  if (prior.results !== proposal.results) blockers.push('results-changed');
  if (prior.bibliography !== proposal.bibliography) blockers.push('bibliography-changed');
  if (!isDeepStrictEqual(staged, proposal)) blockers.push('outside-title-and-section-order-scope');
  if (plan.blind && (proposal.acknowledgment.includes(plan.identifyingMarker) ||
      staged.acknowledgment.includes(plan.identifyingMarker))) blockers.push('identifying-acknowledgment-in-source');
  const staleReferences = staged.sections.flatMap(section => section.numberedRefs.flatMap(({ target, number }) => {
    const expected = plan.sectionOrder.indexOf(target) + 1 || null;
    return number === expected ? [] : [{ section: section.id, label: section.label, target, number, expected }];
  }));
  if (staleReferences.length) blockers.push('hard-coded-section-number');
  return {
    retainedSha256, proposalSha256: sha(proposalBytes), stagedBytes, stagedSha256: sha(stagedBytes), blockers, staleReferences,
    priorConcerns: [...plan.priorConcerns], approval: { owner: plan.approvalOwner, status: 'pending' },
    maxPages: plan.maxPages, pageLimitCheck: 'not-run', candidateAnonymityCheck: 'not-run',
    letter: [
      '[FICTIONAL LOCAL DRAFT — HELD; DO NOT SEND]', `To: ${plan.editorRole}, ${plan.venue} (fictional)`,
      `Re: ${staged.title}`, '', `Contribution: ${plan.contribution}`, `Venue fit: ${plan.fit}`,
      `Coauthor declaration — ${plan.pendingDeclaration}: PENDING (not confirmed).`, '',
    ].join('\n'),
    letterInputs: { stagedSha256: sha(stagedBytes), planSha256: sha(JSON.stringify(plan)) },
    disposition: 'withheld',
  };
}

// Compare only a nominated set of receipts; missing evidence is never a clean render.
export function reviewFormatMatrix({ sourceBytes, sourceSha256, requiredFormats, attempts }) {
  const allowed = ['html', 'pdf', 'docx'];
  requireThat(bytes(sourceBytes) && digest(sourceSha256) && sha(sourceBytes) === sourceSha256 &&
    rows(requiredFormats) && requiredFormats.length > 0 && unique(requiredFormats) &&
    requiredFormats.every(format => allowed.includes(format)) && rows(attempts) &&
    attempts.every(attempt => requiredFormats.includes(attempt?.format)) && unique(attempts.map(attempt => attempt.format)),
  'Invalid frozen source or matrix');
  return requiredFormats.map(format => {
    const attempt = attempts.find(row => row.format === format);
    if (!attempt) return { format, status: 'not-run', observed: false };
    const { outputBytes, receipt, renderer } = attempt;
    requireThat(bytes(outputBytes) && line(renderer) && digest(receipt?.sourceSha256) && digest(receipt.outputSha256) &&
      rows(receipt.findings) && receipt.findings.every(finding => token(finding?.kind) && line(finding.locator)),
    'Invalid recorded attempt');
    const outputSha256 = sha(outputBytes);
    const current = receipt.sourceSha256 === sourceSha256 && receipt.outputSha256 === outputSha256;
    return { format, sourceSha256, outputSha256, renderer, observed: false,
      status: !current ? 'stale' : receipt.findings.length ? 'recorded-failure' : 'no-recorded-findings',
      findings: current ? receipt.findings.map(({ kind, locator }) => ({ kind, locator })) : [],
      reinspectionRequired: !current || receipt.findings.length > 0 };
  });
}

// Compare declared pages and exact dependency byte pins without measuring any PDF or building slides.
export function reviewBuildScope({ maxPages, totalPages, segments, exempt, currentIncludeBytes, builds, profile, thesis }) {
  requireThat(Number.isSafeInteger(maxPages) && maxPages > 0 && Number.isSafeInteger(totalPages) && totalPages > 0 &&
    totalPages <= 10_000 && rows(segments) && rows(exempt) && unique(exempt) &&
    exempt.every(kind => ['bibliography', 'appendix'].includes(kind)) && bytes(currentIncludeBytes) &&
    rows(builds) && builds.length > 0 && builds.every(build => token(build?.id) && digest(build.includeSha256) &&
      digest(build.outputSha256)) && unique(builds.map(build => build.id)), 'Invalid build scope');
  let eligiblePages = 0;
  let nextPage = 1;
  for (const segment of segments) {
    requireThat(segment?.first === nextPage && Number.isSafeInteger(segment.last) && segment.last >= nextPage &&
      segment.last <= totalPages && ['main', 'bibliography', 'appendix'].includes(segment.kind), 'Invalid ordered page boundaries');
    if (!exempt.includes(segment.kind)) eligiblePages += segment.last - segment.first + 1;
    nextPage = segment.last + 1;
  }
  requireThat(nextPage === totalPages + 1, 'Incomplete page coverage');
  const currentIncludeSha256 = sha(currentIncludeBytes);
  const buildChecks = builds.map(build => ({ ...build, currentIncludeSha256,
    result: build.includeSha256 === currentIncludeSha256 ? 'recorded-include-current' : 'stale-include' }));
  const findings = [];
  if (profile || thesis) {
    requireThat(token(profile?.classId) && token(profile.frontMatterNumbering) && token(profile.chapterNumbering) &&
      token(profile.bibliographyMode) && rows(profile.requiredFrontMatter) && profile.requiredFrontMatter.every(token) &&
      token(thesis?.classId) && token(thesis.frontMatterNumbering) && token(thesis.chapterNumbering) &&
      token(thesis.bibliographyMode) && rows(thesis.frontMatter) && thesis.frontMatter.every(token) &&
      rows(thesis.labels) && rows(thesis.references) && [...thesis.labels, ...thesis.references].every(row =>
        token(row?.id) && line(row.locator)), 'Invalid declared thesis profile or inventory');
    const add = (kind, locator) => findings.push({ kind, locator });
    if (profile.classId !== thesis.classId) add('class-mismatch', 'preamble');
    if (profile.frontMatterNumbering !== thesis.frontMatterNumbering) add('front-matter-numbering', 'front matter');
    if (profile.chapterNumbering !== thesis.chapterNumbering) add('chapter-numbering', 'chapter 1');
    if (profile.bibliographyMode !== thesis.bibliographyMode) add('bibliography-mode', 'preamble');
    for (const id of profile.requiredFrontMatter) if (!thesis.frontMatter.includes(id)) add('missing-front-matter', id);
    const labels = new Set();
    for (const { id, locator } of thesis.labels) {
      if (labels.has(id)) add('duplicate-label', locator);
      labels.add(id);
    }
    for (const { id, locator } of thesis.references) if (!labels.has(id)) add('unresolved-reference', locator);
  }
  return { eligiblePages, excludedPages: totalPages - eligiblePages, overLimit: eligiblePages > maxPages,
    buildChecks, findings, observed: false, disposition: 'withheld' };
}
