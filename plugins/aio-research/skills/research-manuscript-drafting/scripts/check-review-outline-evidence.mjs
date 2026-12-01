import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-manuscript-plan.mjs', import.meta.url));
const reviewSlots = new Set(['review-question', 'review-methods', 'appraisal', 'limitations', 'discussion', 'conclusion']);
const isTheme = id => /^theme-.+/.test(id);

function check(evidenceKind, collection, ...files) {
  if (!['review-evidence', 'other-evidence'].includes(evidenceKind) ||
      !['no-proposed-data-collection', 'proposed-data-collection'].includes(collection) ||
      (files.length !== 3 && files.length !== 4)) {
    throw new Error('Usage: check-review-outline-evidence.mjs EVIDENCE_KIND COLLECTION PLAN CLAIMS SOURCE [REVIEW]');
  }
  const envelope = { kind: 'review-outline-evidence', schemaVersion: 1, evidenceKind, collection };
  if (evidenceKind !== 'review-evidence' || collection !== 'no-proposed-data-collection') {
    return { ...envelope, route: null, status: 'not-ready', findings: [{ code: 'review-route-not-applicable' }] };
  }

  const child = spawnSync(process.execPath, [checker, ...files], {
    encoding: 'utf8', timeout: 10000, maxBuffer: 8 * 1024 * 1024, windowsHide: true,
  });
  if (child.error) throw child.error;
  if (child.status !== 0 && child.status !== 1) {
    throw new Error(child.stderr.trim() || 'Manuscript plan checker did not return a report.');
  }
  const { kind, schemaVersion, sections, displays, allocatedWords: submittedWords, status, findings, ...plan } = JSON.parse(child.stdout);
  if (kind !== 'manuscript-plan-handoff' || schemaVersion !== 1) throw new Error('Unexpected manuscript plan report.');

  const included = sections.filter(({ id }) => reviewSlots.has(id) || isTheme(id));
  const slotIds = new Set(included.map(({ id }) => id));
  const themeFindings = findings.filter(({ sectionId }) => isTheme(sectionId));
  const outline = included.map(section => {
    if (!isTheme(section.id)) return section;
    const missingPrimary = section.claims.filter(claim => claim.evidence.length === 0);
    for (const claim of missingPrimary) {
      findings.push({ code: 'missing-primary-evidence', sectionId: section.id, claimId: claim.id });
    }
    const blocked = missingPrimary.length > 0 || themeFindings.some(({ sectionId }) => sectionId === section.id);
    return { ...section, disposition: blocked ? 'blocked' : 'no-recorded-theme-blocker' };
  });
  if (!slotIds.has('appraisal')) findings.push({ code: 'missing-appraisal-section' });
  if (!slotIds.has('limitations')) findings.push({ code: 'missing-limitations-section' });
  if (!included.some(({ id }) => isTheme(id))) findings.push({ code: 'missing-theme-section' });
  const excludedSectionIds = sections.filter(({ id }) => !slotIds.has(id)).map(({ id }) => id);
  for (const sectionId of excludedSectionIds) findings.push({ code: 'slot-excluded-from-review', sectionId });
  const excluded = new Set(excludedSectionIds);

  return { ...envelope, ...plan, route: 'review', status: findings.length ? 'not-ready' : status,
    submittedWords, allocatedWords: outline.reduce((total, section) => total + section.words, 0),
    sections: outline, displays: displays.filter(({ sectionId }) => !excluded.has(sectionId)), excludedSectionIds, findings };
}

try {
  const report = check(...process.argv.slice(2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.status === 'recorded-review-ready' ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
