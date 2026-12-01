import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const evidence = new URL(
  '../../../skills/research-supervision-milestones/assets/capacity-replan-evidence.md',
  import.meta.url,
);

function readPinnedJson(markdown, label, size, sha256) {
  const fence = '```';
  // Latin-1 gives a reversible byte view. Do not trim or normalize the body.
  const pattern = new RegExp(`^${fence}${label}\\.json\\n([\\s\\S]*?)^${fence}$`, 'gm');
  const blocks = [...markdown.matchAll(pattern)];
  assert.equal(blocks.length, 1, `expected exactly one ${label} block`);
  const bytes = Buffer.from(blocks[0][1], 'latin1');
  assert.equal(bytes.length, size, `${label} byte count`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, `${label} SHA-256`);
  return JSON.parse(bytes.toString('utf8'));
}

// Deliberately scoped to the synthetic records. No production or dispatch interface.
function plan({ capacity, window, packages }) {
  const committed = [];
  const deferred = [];
  let remaining = capacity;
  for (const { id, owner, units } of packages) {
    if (units <= remaining) {
      committed.push(id);
      remaining -= units;
    } else {
      const quantity = `${units} ${units === 1 ? 'unit' : 'units'}`;
      deferred.push({
        id,
        owner,
        reason: 'Does not fit after higher-priority commitments.',
        blocker: `Needs ${quantity}; ${remaining} remain in the ${window}.`,
        reconsiderationTrigger: `Confirm at least ${units} free ${units === 1 ? 'unit' : 'units'} in the next review window.`,
      });
    }
  }
  return { committed, used: capacity - remaining, remaining, deferred };
}

test('original: retains the third ordered package with its exact deferral evidence', () => {
  const markdown = readFileSync(evidence, 'latin1');
  const input = readPinnedJson(markdown, 'original-input', 269,
    '01278445e3df2b79eb3e38bab775ee7e657a9f2548c750abdeba309950d1d0da');
  const expected = readPinnedJson(markdown, 'original-output', 406,
    '66c1038f6e099d27d04a20db83693c5d2080975c546f60be8f403dede9ef8102');
  assert.deepEqual(plan(input), expected);
});

test('consolidated: six hours fund only one four-hour check and keep an owned deferral', () => {
  const result = plan({
    capacity: 6,
    window: 'toy review window',
    packages: [
      { id: 'methods-check', owner: 'reviewer-a', units: 4 },
      { id: 'results-check', owner: 'reviewer-b', units: 4 },
    ],
  });
  assert.deepEqual(result.committed, ['methods-check']);
  assert.equal(result.used, 4);
  assert.equal(result.remaining, 2);
  assert.equal(result.deferred.length, 1);
  assert.equal(result.deferred[0].id, 'results-check');
  assert.equal(result.deferred[0].owner, 'reviewer-b');
  assert.equal(result.deferred[0].reconsiderationTrigger, 'Confirm at least 4 free units in the next review window.');
});
