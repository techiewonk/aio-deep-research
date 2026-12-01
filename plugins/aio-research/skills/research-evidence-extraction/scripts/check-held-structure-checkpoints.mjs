import { points, sha256 } from './structured-evidence-primitives.mjs';

// The fixture supplies typed section elements; this does not infer document layout.
function indexSection(section, pin) {
  return section.elements.map(({ id, kind, text }) => ({ id, kind, locator: {
    sourceSha256: pin, section: section.id, element: id, kind, start: 0, end: points(text).length
  } }));
}

export function checkpointStructure(sections, split) {
  if (!Number.isSafeInteger(split) || split < 1 || split >= sections.length) throw new Error('invalid split');
  const sourceSha256 = sha256(JSON.stringify(sections));
  return { split, sourceSha256, before: sections.slice(0, split).flatMap(section => indexSection(section, sourceSha256)) };
}

export function resumeStructure(sections, checkpoint) {
  const { split, sourceSha256, before } = checkpointStructure(sections, checkpoint.split);
  if (checkpoint.sourceSha256 !== sourceSha256) throw new Error('stale source digest');
  if (JSON.stringify(checkpoint.before) !== JSON.stringify(before)) throw new Error('checkpoint locator mismatch');
  const after = sections.slice(split).flatMap(section => indexSection(section, sourceSha256));
  const all = [...checkpoint.before, ...after];
  const locate = (id, kind) => all.find(entry => entry.id === id && entry.kind === kind)?.locator ?? null;
  return {
    split, sourceSha256, references: all.filter(entry => entry.kind === 'reference').map(entry => {
      const caption = locate(entry.id, 'caption');
      const table = locate(entry.id, 'table');
      return { id: entry.id, reference: entry.locator, caption, table,
        state: !table ? 'unresolved' : 'located', reason: !table ? (caption ? 'caption-only' : 'table-missing') : null };
    })
  };
}
