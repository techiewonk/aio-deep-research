import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applyOutlineAmendment, outlinePreviewDigest, previewOutlineAmendment,
} from '../../../skills/research-manuscript-drafting/scripts/check-pinned-outline-amendment.mjs';

const guide = readFileSync(new URL('../../../skills/research-manuscript-drafting/assets/contribution-methods-and-outline-review.md', import.meta.url), 'utf8');
function fixture(name) {
  const blocks = [...guide.matchAll(/^```json ([a-z]+)\r?\n([\s\S]*?)^```$/gm)].filter(match => match[1] === name);
  assert.equal(blocks.length, 1, name);
  return JSON.parse(blocks[0][2]);
}

test('contribution handoff aligns two contrasts, the counterexample and the bounded Chinese revision', () => {
  const { draft, roles, gap, rejected, contributions, findings, replacementTitle, replacementConclusion, holds } = fixture('contribution');
  assert.deepEqual(roles.map(r => [r.key, r.category, r.role]), [
    ['toy-layout', 'layout walkthrough', 'baseline and category limitation'],
    ['toy-returns', 'return counts', 'close counterexample; concurrent preprint'],
  ]);
  assert.match(roles[0].contrast, /Positions only/);
  assert.match(roles[1].contrast, /One shelf.*two existing shelf layouts over seven days/);
  assert.deepEqual(gap, { at: `${draft}/Intro/2`, status: 'contradicted', counterexample: roles[1].passage.split(': ')[0] });
  assert.match(rejected.text, /First evidence.*any shelf/);
  assert.match(rejected.requires[0], /P3\/§3 and P3\/Table 2.*exposure and denominators/);
  assert.deepEqual(findings.map(f => [f.at, f.code, f.evidence]), [
    [`${draft}/标题`, 'population-overreach', contributions[0].evidence],
    [`${draft}/结论`, 'omitted-null-ablation', contributions[1].evidence],
  ]);
  assert.deepEqual(contributions.map(({ at, evidence }) => [at, evidence]), [
    ['D4/贡献/1', 'R2/Table 1/two-shelf counts'], ['D4/贡献/2', 'R2/Table 2/border ablation'],
  ]);
  assert.match(replacementTitle, /同一房间两处陈列架的七日归还/);
  assert.match(replacementConclusion, /同一房间两处陈列架的七日归还.*未显示明显变化/);
  assert.deepEqual(holds.map(h => [h.item, h.reason]), [
    [roles[1].key, 'citation-key-unresolved'], ['room ledger label', 'anonymization-conflict'],
  ]);
});

test('Methods reconciliation keeps independent protocol and run locators and does not substitute crude evidence', () => {
  const { rows, revision, open } = fixture('methods');
  assert.deepEqual(rows.map(r => [r.finding, r.protocol.at, r.run.at]), [
    ['omitted-exclusions', 'P2/§3', 'R2/log/exclusions'],
    ['version-drift', 'P2/§4', 'R2/env/library'],
    ['unmentioned-imputation', 'P2/§5', 'R2/log/missing'],
    ['layout-unit-omitted', 'P2/§1', 'R2/log/design'],
    ['causal-overreach', 'P2/§1', 'R2/log/design'],
    ['covariate-deviation', 'P2/§6', 'R2/model/terms'],
  ]);
  for (const { draft, run } of rows) {
    assert.ok(draft.at.startsWith(`${revision}/`));
    assert.notEqual(draft.value, run.value);
  }
  assert.deepEqual(rows.filter(r => r.draft.value === null).map(r => r.item), ['missing-data', 'planned-covariate']);
  assert.match(open.find(r => r.item === 'deviation-rationale').needed, /exclusions, library change, imputation and omitted covariate/);
  assert.ok(open.some(r => r.item === 'reporting-checklist v1/item 4'));
  const binding = open.find(r => r.item === 'D4/Results/2 adjusted claim');
  assert.match(binding.report, /crude row cannot support the adjusted claim/);
  assert.match(binding.needed, /exact R2 PDF page and readable adjusted row, column, units and headers/);
});

test('notebook crosswalk exports only the visible dated entries and an opaque hold', () => {
  const { steps, hold } = fixture('notebook');
  assert.deepEqual(steps.map(r => [r.step, r.date, r.at]), [
    ['list display cards', '2001-03-01', 'ToyLog N1/entry 1'],
    ['group cards by shelf', '2001-03-02', 'ToyLog N1/entry 2'],
    ['tally cards per group', '2001-03-03', 'ToyLog N1/entry 3'],
  ]);
  assert.deepEqual(hold, { kind: 'restricted-attachment', status: 'open', used: false });
});

const encode = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const base = {
  schemaVersion: 1,
  title: '陳列 / Exposición',
  options: { scope: '室内', locale: 'es', keep: ['préface', '範囲'] },
  items: [{ id: 'shelf', label: 'Étagère', note: 'invented' }],
};
const proposals = [
  { id: 'returns', label: '归还记录', origin: 'user' },
  { id: 'spacing', label: 'Espaciado', origin: 'user' },
  { id: 'returns', label: '归还记录', origin: 'discovered' },
  { id: 'lighting', label: 'Éclairage', origin: 'discovered' },
];

function accepted(preview) {
  return {
    decision: 'accepted',
    baseSha256: preview.baseSha256,
    previewSha256: outlinePreviewDigest(preview),
    selectedIds: ['returns'],
  };
}

test('outline preview deduplicates overlapping origins; only the explicit selection is saved to a new revision', t => {
  const dir = mkdtempSync(join(tmpdir(), 'outline-amendment-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const frozen = join(dir, 'base.json');
  const next = join(dir, 'candidate.json');
  writeFileSync(frozen, encode(base), { flag: 'wx' });
  const bytes = readFileSync(frozen);
  const preview = previewOutlineAmendment(bytes, proposals);
  assert.deepEqual(preview.additions.map(p => [p.id, p.origins, p.status]), [
    ['returns', ['user', 'discovered'], 'provisional'],
    ['spacing', ['user'], 'provisional'], ['lighting', ['discovered'], 'provisional'],
  ]);
  assert.throws(() => applyOutlineAmendment(bytes, proposals, { decision: 'pending' }), /confirmation-required/);
  assert.throws(() => readFileSync(next), { code: 'ENOENT' });
  const candidate = applyOutlineAmendment(readFileSync(frozen), proposals, accepted(preview));
  writeFileSync(next, candidate, { flag: 'wx' });
  assert.deepEqual(JSON.parse(readFileSync(next, 'utf8')), { ...base, items: [...base.items, { id: 'returns', label: '归还记录' }] });
  assert.throws(() => writeFileSync(frozen, candidate, { flag: 'wx' }), { code: 'EEXIST' });
  assert.deepEqual(readFileSync(frozen), encode(base));
  assert.deepEqual(bytes, encode(base));
});

test('outline application rejects stale inputs, ambiguous overlap and non-explicit selections', () => {
  const bytes = encode(base);
  const approval = accepted(previewOutlineAmendment(bytes, proposals));
  assert.throws(() => applyOutlineAmendment(encode({ ...base, title: 'Revision 2' }), proposals, approval), /stale-base/);
  assert.throws(() => applyOutlineAmendment(bytes, proposals.slice(0, -1), approval), /stale-preview/);
  for (const selectedIds of [[], ['returns', 'returns'], ['unlisted']]) {
    assert.throws(() => applyOutlineAmendment(bytes, proposals, { ...approval, selectedIds }), /invalid-selection/);
  }
  assert.throws(() => previewOutlineAmendment(bytes, [...proposals, { ...proposals[0], label: 'A different label' }]), /conflicting-proposal-labels/);
  assert.throws(() => previewOutlineAmendment(bytes, [{ ...proposals[0], id: 'shelf' }]), /existing-item/);
});
