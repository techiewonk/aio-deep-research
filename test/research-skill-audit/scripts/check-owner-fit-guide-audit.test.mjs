import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { auditGuideSet } from '../../../skills/research-skill-audit/scripts/check-owner-fit-guide-audit.mjs';

const asset = new URL('../../../skills/research-skill-audit/assets/owner-fit-guide-audit.md', import.meta.url);
const blocks = [...readFileSync(asset, 'utf8').matchAll(/^```json\r?\n([\s\S]*?)^```\r?$/gm)];
assert.equal(blocks.length, 1, 'Expected exactly one grouped fixture');
const { revision, entry, guides: lines } = JSON.parse(blocks[0][1]);
const guides = Object.freeze(Object.fromEntries(Object.entries(lines).map(([path, rows]) => [path, rows.join('\n')])));
const input = Object.freeze({ revision, entry, guides });
const at = (path, line) => ({ path, line });

test('pinned catalog guide replay locates accessibility and reachability findings', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Guide audit must not fetch URLs'));
  const report = auditGuideSet(input);
  assert.equal(report.revision, revision);
  assert.equal(report.entry, entry);
  const findings = code => report.findings.filter(row => row.code === code);
  assert.deepEqual(findings('skipped-heading'), [
    { code: 'skipped-heading', at: at('index.md', 3), previousLevel: 1, level: 3 },
  ]);
  assert.deepEqual(findings('repeated-vague-link-label'), [4, 4, 5].map(line => ({
    code: 'repeated-vague-link-label', at: at('index.md', line), label: 'click here', count: 3,
  })));
  assert.deepEqual(findings('diagram-alternative-review'), [
    { code: 'diagram-alternative-review', at: at('index.md', 9),
      reason: 'no-evident-description', disposition: 'manual-review' },
  ]);
  assert.deepEqual(findings('broken-local-fragment'), [
    { code: 'broken-local-fragment', at: at('index.md', 6), target: { page: 'index.md', anchor: 'no-such-section' } },
    { code: 'broken-local-fragment', at: at('review.md', 2), target: { page: 'appendix.md', anchor: 'absent-details' } },
  ]);
  assert.equal(report.findings.length, 7);
  assert.deepEqual(report.reachability, [
    { path: 'index.md', status: 'reachable', hops: 0 },
    { path: 'method.md', status: 'reachable', hops: 1 },
    { path: 'steps/screening.md', status: 'reachable', hops: 2 },
    { path: 'review.md', status: 'reachable', hops: 3 },
    { path: 'appendix.md', status: 'reachable', hops: 4 },
    { path: 'orphan.md', status: 'orphan', hops: null },
  ]);
  assert.deepEqual(report.external, [5, 19].map(line => ({ at: at('index.md', line), status: 'availability-unchecked' })));
  assert.equal(fetch.mock.callCount(), 0);
});
