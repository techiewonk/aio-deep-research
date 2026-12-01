import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { basename, dirname, extname, parse, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const severityOrder = ['critical', 'high', 'medium', 'low'];
const disclaimer = 'Scoped evidence only; no accessibility, conformance, or release determination.';
const rule = /^[a-z][a-z0-9-]*@\d+\.\d+\/[a-z0-9][a-z0-9.-]*$/;
const localRule = name => `aio-markdown-source@1.0/${name}`;
const wcag = criterion => `wcag@2.2/${criterion}`;
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 240 &&
  value === value.trim() && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
const fields = ['rule', 'locator', 'impact', 'severity', 'method', 'confidence', 'remediation'];
function requireThat(ok, message) { if (!ok) throw new Error(message); }

// Rendered evidence may use a stable artifact ID (e.g. a package-relative name), not a revision digest.
// The input belongs to ONE verified revision. A complete locator includes the interaction/task when relevant.
export function mergeFindingEvidence(artifactId, observations) {
  requireThat(text(artifactId) && Array.isArray(observations) && observations.length <= 512, 'Invalid finding scope.');
  const groups = new Map();
  for (const row of observations) {
    requireThat(row && typeof row === 'object' && Object.keys(row).length === fields.length &&
      fields.every(key => Object.hasOwn(row, key) && text(row[key])) && rule.test(row.rule) &&
      severityOrder.includes(row.severity) && ['automated', 'manual'].includes(row.method) &&
      ['high', 'medium', 'low'].includes(row.confidence), 'Invalid finding observation.');
    const key = JSON.stringify([artifactId, row.rule, row.locator, row.impact]);
    const finding = groups.get(key) ?? { id: sha256(key), rule: row.rule, locator: row.locator,
      impact: row.impact, severity: row.severity, evidence: [] };
    if (severityOrder.indexOf(row.severity) < severityOrder.indexOf(finding.severity)) finding.severity = row.severity;
    const evidence = { method: row.method, confidence: row.confidence, severity: row.severity, remediation: row.remediation };
    if (!finding.evidence.some(item => JSON.stringify(item) === JSON.stringify(evidence))) finding.evidence.push(evidence);
    groups.set(key, finding);
  }
  return [...groups.values()].map(finding => ({ ...finding, priority: `P${severityOrder.indexOf(finding.severity) + 1}` }))
    .sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id));
}

// Use only in a quiescent trusted local directory. This is not a sandbox for hostile filesystem changes.
function readBounded(path) {
  requireThat(path && !/^[\\/]{2}/.test(path), 'Expected a local artifact path.');
  const absolute = resolve(path);
  const root = parse(absolute).root;
  const unsafe = /[:?*<>|"\x00-\x1f]|[ .]$|^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$) *(?:\.|$)/i;
  if (process.platform === 'win32') requireThat(/^[A-Za-z]:\\$/.test(root) && !/^[A-Za-z]:(?![\\/])/.test(path) &&
    !absolute.slice(root.length).split(sep).some(part => unsafe.test(part)), 'Expected a local artifact path.');
  const parents = [];
  for (let parent = dirname(absolute); parent !== root; parent = dirname(parent)) parents.push(parent);
  for (const parent of parents.reverse()) requireThat(lstatSync(parent).isDirectory(), 'Expected a regular artifact directory.');
  requireThat(lstatSync(absolute).isFile(), 'Expected a regular artifact file.');
  const fd = openSync(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    const { size } = stat;
    requireThat(stat.isFile() && size > 0 && size <= 65_536, 'Expected 1–65536 regular artifact bytes.');
    const data = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < data.length) {
      const count = readSync(fd, data, offset, data.length - offset, null);
      if (!count) break;
      offset += count;
    }
    requireThat(offset === size, 'Artifact size changed during read.');
    return data.subarray(0, size);
  } finally { closeSync(fd); }
}

const headingRule = localRule('heading-sequence');
const imageRule = localRule('informative-image-alt');
const manualAltRule = wcag('1.1.1');
function observeMarkdown(bytes, artifactId) {
  let input;
  try { input = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error('Expected valid UTF-8 Markdown.'); }
  const lines = input.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  requireThat(lines.length <= 256, 'Too many Markdown lines.');
  let priorHeading = 0;
  const present = new Set();
  const observations = [];
  for (const [index, line] of lines.entries()) {
    if (line === '') continue;
    const locator = `line:${index + 1}`;
    const heading = /^(#{1,6}) ([A-Za-z0-9][A-Za-z0-9 ,.'()-]{0,119})$/.exec(line);
    const image = /^!\[([A-Za-z0-9 ,.'()-]{0,120})\]\([a-z0-9-]{1,80}\.png\)$/.exec(line);
    if (heading) {
      present.add(headingRule);
      const level = heading[1].length;
      if (level > priorHeading + 1) observations.push({ rule: headingRule, locator,
        impact: 'Skipped level in the declared heading hierarchy', severity: 'medium', method: 'automated', confidence: 'high',
        remediation: 'Use the level that represents the declared parent and subsection.' });
      priorHeading = level;
    } else if (image) {
      present.add(imageRule);
      if (!image[1].trim()) observations.push({ rule: imageRule, locator,
        impact: 'No text alternative for a declared informative figure', severity: 'high', method: 'automated', confidence: 'high',
        remediation: 'Provide text conveying the information in the figure.' });
    } else {
      requireThat(/^[A-Za-z0-9][A-Za-z0-9 ,.'()]{0,159}$/.test(line), `Unsupported Markdown at ${locator}.`);
    }
  }
  return { findings: mergeFindingEvidence(artifactId, observations), present };
}

const pending = (rule, method, task) => ({ rule, method, task, result: 'not-run' });
function review(path, pin) {
  const artifactId = basename(path);
  requireThat(text(artifactId) && typeof pin === 'string' && pin.length === 64 && /^[a-f0-9]+$/.test(pin),
    'Expected an artifact and independently retained SHA-256.');
  const bytes = readBounded(path);
  const artifactSha256 = sha256(bytes);
  requireThat(artifactSha256 === pin, 'Retained artifact digest mismatch.');
  const ext = extname(artifactId).toLowerCase();
  const format = ['.md', '.markdown'].includes(ext) ? 'markdown' : ext === '.pdf' ? 'pdf' :
    ['.html', '.htm'].includes(ext) ? 'html' : 'unknown';
  let findings = [];
  let checks;
  switch (format) {
    case 'markdown': {
      const observed = observeMarkdown(bytes, artifactId);
      findings = observed.findings;
      checks = [[headingRule, 'Inspect ATX heading hierarchy'], [imageRule, 'Inspect informative figure alt presence']]
        .map(([rule, task]) => ({ rule, task, method: 'automated', result: !observed.present.has(rule) ? 'not-applicable' :
          findings.some(f => f.rule === rule) ? 'fail' : 'pass' }));
      checks.push(pending(manualAltRule, 'manual', 'Review whether the rendered figure alternatives convey the same information'));
      break;
    }
    case 'pdf':
      checks = [pending('pdf-ua@1.0/tagged-structure', 'automated', 'Inspect delivered PDF tags with a PDF structure tool'),
        pending(wcag('1.3.2'), 'manual', 'Test reading order in the delivered PDF'),
        pending(wcag('1.1.1'), 'manual', 'Review informative PDF figure alternatives')];
      break;
    case 'html':
      checks = [pending(wcag('4.1.2'), 'automated', 'Inspect figure controls for names, roles and states'),
        pending(wcag('2.1.1'), 'manual', 'Complete each interactive figure task by keyboard'),
        pending(wcag('1.1.1'), 'manual', 'Review the rendered figure alternative')];
      break;
    default:
      checks = [pending('aio-artifact-scope@1.0/unknown-format', 'manual', 'Identify format and select a safe, appropriate review')];
  }
  return { schemaVersion: 1, artifactId, artifactSha256, format, manualReviewRequired: format === 'unknown', checks, findings, disclaimer };
}

function csv(report) {
  // No cells contain untrusted artifact text or filenames.
  const rows = [['status', 'artifact_sha256', 'id', 'locator', 'rule', 'priority', 'remediation']];
  for (const finding of report.findings) rows.push(['finding', report.artifactSha256, finding.id, finding.locator, finding.rule,
    finding.priority, finding.evidence[0].remediation]);
  for (const check of report.checks.filter(item => item.method === 'manual' && item.result === 'not-run')) {
    rows.push(['manual-not-run', report.artifactSha256, '', '', check.rule, '', check.task]);
  }
  return rows.map(row => row.map(cell => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\r\n') + '\r\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [path, pin, mode = 'json', ...extra] = process.argv.slice(2);
    requireThat(path && pin && ['json', 'csv'].includes(mode) && extra.length === 0,
      'Usage: check-accessibility-artifact-scope-and-counts.mjs ARTIFACT RETAINED_SHA256 [json|csv]');
    const report = review(path, pin);
    requireThat(mode !== 'csv' || report.format === 'markdown', 'CSV export is limited to Markdown.');
    process.stdout.write(mode === 'csv' ? csv(report) : `${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = 0; // Successful report generation, not a pass on the artifact.
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  }
}
