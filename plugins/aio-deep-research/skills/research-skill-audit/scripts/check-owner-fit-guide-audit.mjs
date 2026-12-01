import { posix } from 'node:path';
import { auditDocReferences } from './check-documentation-inventory-and-rule-scope.mjs';

const vagueLabels = new Set(['click here', 'here', 'read more', 'learn more', 'more']);
const guidePath = /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.md$/i;
const withoutCode = line => line.replace(/(`+)[^`]*\1/g, ' ');

// Bounded Markdown subset for catalog guides, not a renderer or a conformance checker.
function scanGuide(path, markdown) {
  const headings = new Set();
  const findings = [];
  const links = [];
  let previousLevel;
  let fence;
  for (const [i, raw] of markdown.split(/\r?\n/).entries()) {
    const at = { path, line: i + 1 };
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(raw)?.[1];
      if (close?.[0] === fence.marker[0] && close.length >= fence.marker.length) {
        if (fence.diagram && !fence.description) {
          findings.push({ code: 'diagram-alternative-review', at: fence.at,
            reason: 'no-evident-description', disposition: 'manual-review' });
        }
        fence = undefined;
      } else if (fence.diagram && /^\s*accDescr:\s*\S/.test(raw)) {
        fence.description = true;
      }
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})[ \t]*([^ \t]*)/.exec(raw);
    if (open) {
      fence = { marker: open[1], diagram: open[2] === 'mermaid', at, description: false };
      continue;
    }
    if (/^(?: {4}|\t)/.test(raw)) continue;
    const heading = /^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/.exec(raw);
    if (heading) {
      const level = heading[1].length;
      if (previousLevel !== undefined && level > previousLevel + 1) {
        findings.push({ code: 'skipped-heading', at, previousLevel, level });
      }
      previousLevel = level;
      const base = heading[2].replace(/[ \t]+#+$/, '').trim().toLowerCase()
        .replace(/[^a-z0-9_ \t-]/g, '').replace(/[ \t]+/g, '-');
      if (base) {
        let slug = base;
        for (let suffix = 1; headings.has(slug); suffix += 1) slug = `${base}-${suffix}`;
        headings.add(slug);
      }
    }
    for (const [, label, href] of withoutCode(raw).matchAll(/(?<!!)\[([^\[\]\r\n]+)\]\(([^\s()]+)\)/g)) {
      links.push({ at, label: label.trim().replace(/\s+/g, ' ').toLowerCase(), href });
    }
  }
  if (fence?.diagram && !fence.description) {
    findings.push({ code: 'diagram-alternative-review', at: fence.at,
      reason: 'no-evident-description', disposition: 'manual-review' });
  }
  return { headings: [...headings], findings, links };
}

function normalizeReference({ at, href }) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return { at, kind: 'external' };
  if (href.startsWith('/') || href.includes('\\') || href.includes('?')) return null;
  const i = href.indexOf('#');
  const name = i < 0 ? href : href.slice(0, i);
  let anchor;
  try { anchor = i < 0 ? null : decodeURIComponent(href.slice(i + 1)) || null; }
  catch { return null; } // Malformed encodings are outside the supported subset.
  const page = name ? posix.join(posix.dirname(at.path), name) : at.path;
  if (!guidePath.test(page)) return null; // No reads, including for out-of-set or escaped targets.
  return { at, kind: 'local', target: { page, anchor } };
}

export function auditGuideSet({ revision, entry, guides }) {
  if (typeof revision !== 'string' || !revision.trim()) throw new Error('A pinned revision label is required');
  if (!Object.hasOwn(guides, entry)) throw new Error('Entry guide must be in the pinned set');
  const documents = Object.entries(guides).map(([path, body]) => {
    if (!guidePath.test(path) || typeof body !== 'string') throw new Error('Expected canonical guide paths and Markdown strings');
    return [path, scanGuide(path, body)];
  });
  const pages = Object.fromEntries(documents.map(([path, doc]) => [path, doc.headings]));
  const findings = [];
  const references = [];
  for (const [, doc] of documents) {
    findings.push(...doc.findings);
    const counts = new Map();
    for (const link of doc.links) {
      counts.set(link.label, (counts.get(link.label) ?? 0) + 1);
      const reference = normalizeReference(link);
      if (reference) references.push(reference);
    }
    for (const { at, label } of doc.links) {
      const count = counts.get(label);
      if (vagueLabels.has(label) && count > 1) findings.push({ code: 'repeated-vague-link-label', at, label, count });
    }
  }
  const results = auditDocReferences({ pages, references });
  const adjacency = new Map(documents.map(([path]) => [path, []]));
  for (const { at, status, target } of results) {
    if (status === 'availability-unchecked') continue;
    const knownPage = Object.hasOwn(pages, target.page);
    if (status === 'broken-local') findings.push({ code: knownPage ? 'broken-local-fragment' : 'guide-not-in-set', at, target });
    // A fragment error doesn't prevent navigation to a known page.
    if (knownPage) adjacency.get(at.path).push(target.page);
  }
  const hops = new Map([[entry, 0]]);
  const queue = [entry];
  for (let i = 0; i < queue.length; i += 1) {
    for (const page of adjacency.get(queue[i])) {
      if (hops.has(page)) continue;
      hops.set(page, hops.get(queue[i]) + 1);
      queue.push(page);
    }
  }
  return {
    revision, entry, findings,
    reachability: documents.map(([path]) => hops.has(path)
      ? { path, status: 'reachable', hops: hops.get(path) } : { path, status: 'orphan', hops: null }),
    external: results.filter(row => row.status === 'availability-unchecked'),
  };
}
