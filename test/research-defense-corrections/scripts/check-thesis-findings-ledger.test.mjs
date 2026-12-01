import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildFindingsLedger } from '../../../skills/research-defense-corrections/scripts/check-thesis-findings-ledger.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const source = (channel, content, sourceLocator) => ({ channel, artifactSha256: sha(content), sourceLocator });

test('thesis findings ledger merges duplicate observations without collapsing the committee request', () => {
  const review = source('self-review', 'Toy review: appendix reference unresolved', 'review note 4');
  const build = source('build', 'Toy build: reference app:counts not found', 'build log line 12');
  const committeeSource = source('committee', 'Toy minutes: define excluded rows in the appendix', 'minutes item 2');
  const finding = {
    id: 'appendix-reference', kind: 'finding', locator: 'Toy thesis §2.4', owner: 'toy build editor',
    closureCheck: { inspect: 'Inspect the next revision’s build log for app:counts', expect: 'No unresolved app:counts reference' },
    source: review,
  };
  // Deliberately reuse the same ID and locator in the other namespace.
  const committee = {
    ...finding, kind: 'committee-request', owner: 'toy appendix editor', source: committeeSource,
    closureCheck: { inspect: 'Read the appendix exclusion note in the revised toy thesis', expect: 'The note defines what counts as an excluded row' },
    request: { text: 'Define excluded rows in the appendix.', ruleId: 'toy-rule-2' },
  };
  const evidence = {
    ...finding, id: 'appendix-count-source', owner: 'toy table owner',
    closureCheck: { inspect: 'Compare the toy appendix count to the toy tally sheet', expect: 'Both list the same retained count' },
  };
  const input = {
    round: 'toy-round-2', thesisSha256: sha('Toy thesis revision 2'),
    findings: [finding, committee, { ...finding, source: build }, finding, evidence],
  };
  const entry = ({ source: _source, ...row }, sources) => ({ ...row, status: 'open', sources });
  assert.deepEqual(buildFindingsLedger(input), {
    round: input.round, thesisSha256: input.thesisSha256,
    findings: [entry(finding, [review, build]), entry(committee, [committeeSource]), entry(evidence, [review])],
  });
  assert.throws(() => buildFindingsLedger({ ...input, findings: [finding, { ...finding, owner: 'other toy editor', source: build }] }), /Conflicting records/);
  assert.throws(() => buildFindingsLedger({ ...input, findings: [{ ...committee, source: review }] }), /Invalid source channel/);
  assert.throws(() => buildFindingsLedger({ ...input, findings: [{ ...committee, closureCheck: { inspect: 'Read the appendix' } }] }), /Invalid expected observation/);
});
