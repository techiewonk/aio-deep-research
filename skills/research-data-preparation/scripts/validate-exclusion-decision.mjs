const hasFields = (value, fields) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));

function readDecision(bytes) {
  if (bytes.length > 4096) throw new Error('Synthetic exclusion decision exceeds 4 KiB.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const decision = JSON.parse(text);

  // Once syntax is valid, a quoted token followed by a colon is an object key.
  // Consume whole strings, and compare decoded names within each object only.
  const objects = [];
  for (const [token, quoted, colon] of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")[ \t\r\n]*(:)?|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (colon) {
      const key = JSON.parse(quoted);
      const keys = objects.at(-1);
      if (keys.has(key)) throw new Error('Duplicate JSON object key in exclusion decision.');
      keys.add(key);
    }
  }
  return decision;
}

// The only allowed exclusion in this fixture is an explicitly null candidate.
// missingCandidateIds must be derived from the rows before preparation.
export function validateExclusionDecision(bytes, missingCandidateIds) {
  const record = readDecision(bytes);
  if (!hasFields(record, ['kind', 'schemaVersion', 'exclusions']) || record.schemaVersion !== 1 ||
      record.kind !== 'synthetic-pair-exclusion-decision' || !Array.isArray(record.exclusions)) {
    throw new Error('Expected a version 1 synthetic pair exclusion decision.');
  }
  const remaining = new Set(missingCandidateIds);
  for (const exclusion of record.exclusions) {
    if (!hasFields(exclusion, ['id', 'reason']) || exclusion.reason !== 'missing-candidate' ||
        !remaining.delete(exclusion.id)) {
      throw new Error('Exclusion must name a distinct row with a missing candidate.');
    }
  }
  if (remaining.size) throw new Error('Every missing candidate needs a documented exclusion.');
  return record.exclusions;
}
