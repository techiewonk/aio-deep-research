import { createHash } from 'node:crypto';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const token = value => typeof value === 'string' && /^[a-zA-Z0-9][\w.-]*$/.test(value);

function canonicalPath(path) {
  if (typeof path !== 'string' || !/^[\w./-]+$/.test(path) || path.startsWith('/')) return null;
  const parts = path.split('/');
  if (parts.some(part => !part || part === '..')) return null;
  return parts.filter(part => part !== '.').join('/') || null;
}

function* rows(body, tool) {
  if (tool === 'semgrep') {
    if (!Array.isArray(body?.results)) throw new Error('Malformed Semgrep fixture');
    for (const [i, row] of body.results.entries()) {
      yield [row?.check_id, row?.path, row?.start, row?.end, `results[${i}]`];
    }
    return;
  }
  if (body?.version !== '2.1.0' || !Array.isArray(body.runs) || !body.runs.length) {
    throw new Error('Malformed SARIF fixture');
  }
  for (const [i, run] of body.runs.entries()) {
    if (!Array.isArray(run?.results)) throw new Error('Missing SARIF results');
    for (const [j, row] of run.results.entries()) {
      if (row?.locations !== undefined && (!Array.isArray(row.locations) || row.locations.length > 1)) {
        throw new Error('Unsupported SARIF location list');
      }
      const location = row?.locations?.[0]?.physicalLocation;
      // Do not approximate indirect URI resolution in this bounded fixture reader.
      if (location?.artifactLocation?.uriBaseId !== undefined || location?.artifactLocation?.index !== undefined) {
        throw new Error('Unsupported SARIF URI resolution');
      }
      const r = location?.region;
      yield [row?.ruleId, location?.artifactLocation?.uri,
        { line: r?.startLine, col: r?.startColumn }, { line: r?.endLine, col: r?.endColumn },
        `runs[${i}].results[${j}]`];
    }
  }
}

// A bounded reader for supplied fictional fixture bytes, not a scanner or a general parser.
// expectedPaths and ruleAliases are trusted, predeclared fixture policy, not report content.
export function reviewSavedReports(inputs, expectedPaths, ruleAliases, requiredIds) {
  const findings = new Map();
  const locationGaps = [];
  const seen = new Set();
  const reports = inputs.map(({ manifest, bytes }) => {
    const { id, tool, revision, rules, scope, status, skipped = [] } = manifest;
    if (![id, revision, rules, scope].every(token) || seen.has(id) ||
        !['sarif', 'codeql', 'semgrep'].includes(tool) ||
        !['complete', 'interrupted', 'unavailable'].includes(status) ||
        !Array.isArray(skipped) || !expectedPaths.has(scope) ||
        skipped.some(path => canonicalPath(path) !== path || !expectedPaths.get(scope).has(path))) {
      throw new Error('Invalid or duplicate fixture manifest');
    }
    seen.add(id);
    const report = { id, tool, revision, rules, scope, status, skipped: [...skipped],
      fixtureManifestSha256: digest(JSON.stringify(manifest)), reportSha256: bytes == null ? null : digest(bytes), resultCount: null };
    if (bytes == null || status === 'unavailable') {
      report.status = 'unavailable';
      return report;
    }
    let parsed;
    try {
      parsed = [...rows(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), tool)];
      if (parsed.some(([rule]) => !token(rule))) throw new Error('Missing fixture rule');
    } catch {
      report.status = 'malformed';
      return report;
    }
    report.resultCount = parsed.length;
    const allowed = expectedPaths.get(scope);
    for (const [rule, rawPath, start, end, locator] of parsed) {
      const origin = { reportId: id, locator };
      const path = canonicalPath(rawPath);
      const span = [start?.line, start?.col, end?.line, end?.col];
      const validSpan = span.every(n => Number.isSafeInteger(n) && n > 0) &&
        (span[2] > span[0] || (span[2] === span[0] && span[3] >= span[1]));
      if (rawPath == null || (path && allowed.has(path) && !validSpan)) {
        locationGaps.push({ ...origin, status: 'unknown-location' });
      } else if (!path || !allowed.has(path)) {
        locationGaps.push({ ...origin, status: 'rejected-path' });
      } else {
        const identity = ruleAliases.get(`${tool}:${rules}:${rule}`) ?? `${tool}:${rules}:${rule}`;
        const key = JSON.stringify([revision, identity, path, span]);
        if (!findings.has(key)) findings.set(key, { revision, identity, path, span, origins: [] });
        findings.get(key).origins.push(origin);
      }
    }
    return report;
  });
  const missingReportIds = [...requiredIds].filter(id => !seen.has(id));
  const coverage = reports.length && !missingReportIds.length &&
    reports.every(r => r.status === 'complete' && !r.skipped.length) &&
    !locationGaps.length ? 'complete-for-supplied-scope' : 'incomplete';
  return { reports, findings: [...findings.values()], locationGaps, missingReportIds, coverage };
}
