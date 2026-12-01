import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkEditorialProfile, syntheticCase } from '../../skills/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.mjs';
import {
  chapterReadiness, comparativeHandoff, digest, discussionHandoff, normalizationPreview,
  previewVenueOrder, reportingCrosswalk, reviewParagraphSequence, theoryBlueprint, venueProfile,
} from '../../skills/research-manuscript-drafting/scripts/check-manuscript-evidence-handoffs.mjs';

function comparison() {
  const row = (id, section, role, lineage, domain, baseline, observed) => ({
    id, section, role, lineage, domain, metric: 'tiles placed', baselineId: `reference-${domain}`,
    baseline, observed, locator: `toy-ledger#${id}`,
  });
  const ledger = [
    row('first', 'main', 'primary', 'original', 'small-board', 10, 8),
    row('alternate', 'main', 'sensitivity', 'original', 'small-board', 10, 12),
    row('omit-frame', 'ablation', 'ablation', 'original', 'small-board', 10, 7),
    row('repeat-frame', 'ablation', 'ablation', 'reproduced', 'small-board', 10, 6),
    row('wide-board', 'generalization', 'generalization', 'new-test', 'wide-board', 15, 14),
    ...Array.from({ length: 5 }, (_, n) => row(`detail-${n}`, 'main', 'descriptive', 'original', 'small-board', 10, 8)),
  ];
  const prose = [0, 2, 3, 4].map(index => {
    const { id, role, domain, locator, baseline, observed } = ledger[index];
    return { rowId: id, role, domain, locator, delta: { kind: 'absolute', value: observed - baseline } };
  });
  return {
    ledger, table: structuredClone(ledger), prose,
    omitted: [ledger[1], ...ledger.slice(5)].map(({ id }) => ({ id, reason: id === 'alternate' ?
      'Sensitivity check is visible in the table; it does not replace the prespecified contrast.' :
      'Detail repeats the comparison at the same scope; retain it in the table for lookup.' })),
    references: [{ locator: 'draft#results-p1', destination: 'table-1' }], destinations: [{ id: 'table-1' }],
    assertions: [{ kind: 'planned', locator: 'proposal#p1', value: 12 }],
  };
}

test('selective results keep the adverse main comparison first and separate source lineages', () => {
  const input = comparison();
  assert.equal(input.table.length, 10);
  assert.deepEqual(input.prose.map(p => p.delta.value), [-2, -3, -4, -1]);
  assert.deepEqual(comparativeHandoff(input), []);

  const adverse = input.prose[0];
  adverse.delta.value = -0.2; // Relative fraction incorrectly labeled absolute.
  input.prose.unshift({ rowId: 'alternate', role: 'primary', domain: 'small-board',
    locator: 'toy-ledger#alternate', delta: { kind: 'relative', value: 0.2 } });
  input.omitted = input.omitted.filter(note => !['alternate', 'detail-0'].includes(note.id));
  input.table[3].observed = input.table[2].observed;
  input.table[3].locator = input.table[2].locator;
  input.ledger[4].baseline = input.table[4].baseline = null;
  input.prose[4].domain = 'all-boards';
  input.assertions.push({ kind: 'measured', locator: 'proposal#p2', value: 12 });
  input.references.push({ locator: 'proposal#p3', destination: 'figure-9' });
  assert.deepEqual(comparativeHandoff(input), [
    { code: 'table-provenance-mismatch', id: 'repeat-frame', detail: null },
    { code: 'comparison-input-missing', id: 'wide-board', detail: 'baseline or observed value' },
    { code: 'primary-must-lead', id: 'first', detail: null },
    { code: 'narrative-role-mismatch', id: 'alternate', detail: 'sensitivity' },
    { code: 'delta-kind-or-value-mismatch', id: 'first', detail: null },
    { code: 'narrative-domain-mismatch', id: 'wide-board', detail: 'wide-board' },
    { code: 'missing-omission-rationale', id: 'detail-0', detail: null },
    { code: 'missing-display-destination', id: 'proposal#p3', detail: 'figure-9' },
    { code: 'measured-assertion-open', id: 'proposal#p2', detail: 'unsupported' },
  ]);
});

test('use exactly one recorded style rule while the profile, venue and draft are current', () => {
  const sha = value => createHash('sha256').update(value).digest('hex');
  const exemplars = [
    { id: 'finding-first', text: 'The note led with the result, then gave the setting.', proposedRule: 'finding > setting > limit' },
    { id: 'conventional', text: 'This note led with the setting.', proposedRule: 'setting > finding > limit' },
    { id: 'limit-first', text: 'Limits appeared first in this note.', proposedRule: 'limit > setting > finding' },
  ];
  const locators = exemplars.map(({ id, text }, i) => ({ id, locator: `toy-excerpt-${i + 1}#p1`, sha256: sha(text) }));
  const permits = locators.map(({ id, sha256 }) => ({ id, sha256 }));
  const { proposedRules } = checkEditorialProfile({ ...syntheticCase(), exemplars, permits });
  const profile = venueProfile({ venue: 'toy-review', revision: 'guidance-v1', proposedRules, locators });
  assert.equal(profile.schemaVersion, 1);
  assert.deepEqual(profile.candidates.map(({ locator }) => locator), locators.map(({ locator }) => locator));
  const draft = [
    { id: 'setting', text: 'We counted tiles on the small board [@toy-setting].', claims: ['toy-setting'] },
    { id: 'finding', text: 'Two fewer tiles fit on that board [@toy-count].', claims: ['toy-count'], values: [-2] },
    { id: 'limit', text: 'The result does not cover wider boards.' },
  ];
  const decision = { ruleId: 'finding-first', status: 'accepted', profileDigest: digest(profile), draftDigest: digest(draft) };
  const input = { profile, venue: profile.venue, revision: profile.revision, draft, decision };
  const expected = [draft[1], draft[0], draft[2]];
  const { status, preview } = previewVenueOrder(input);
  assert.equal(status, 'preview');
  assert.deepEqual(preview, expected); // Exact claim records, values and citekeys; paragraph bytes never change.
  assert.notEqual(preview[0], draft[1]);
  assert.equal(previewVenueOrder({ ...input, venue: 'other-venue' }).status, 'stale-profile');
  assert.equal(previewVenueOrder({ ...input, revision: 'guidance-v2' }).status, 'stale-profile');
  assert.equal(previewVenueOrder({ ...input, decision: { ...decision, ruleId: 'limit-first', status: 'pending' } }).preview, null);
  assert.equal(previewVenueOrder({ ...input, draft: expected }).status, 'decision-missing-or-stale');
});

test('readiness report keeps optional misses distinct from blocked conclusions', () => {
  assert.deepEqual(chapterReadiness([
    { id: 'table-1', state: 'unverified', priority: 'essential', owner: 'toy-table-owner', conclusion: 'C1' },
    { id: 'figure-2', state: 'missing', priority: 'optional', owner: 'toy-illustration-owner' },
  ]), [
    { id: 'table-1', status: 'unverified', owner: 'toy-table-owner', blocks: 'C1' },
    { id: 'figure-2', status: 'missing', owner: 'toy-illustration-owner', blocks: null },
  ]);
});

test('manual reverse outline locates the unanswered promise and separates bibliography and build', () => {
  const paragraphs = [
    { id: 'I1', locator: 'toy.md#L3', section: 'introduction', role: 'promise', citations: [], text: 'We compare small and wide boards.' },
    { id: 'R1', locator: 'toy.md#L7', section: 'results', role: 'observation', citations: ['toy-notes'], text: 'We counted eight tiles on the small board [@toy-notes].' },
    { id: 'D1', locator: 'toy.md#L11', section: 'discussion', role: 'boundary', citations: [], text: 'This observation describes one board.' },
  ];
  const receipt = reviewParagraphSequence({ paragraphs, manuscriptRevision: digest(paragraphs),
    promises: [{ id: 'P1', opening: 'I1', locator: 'toy.md#L3', answer: 'R1', assessment: 'partial' }],
    bibliography: ['toy-notes', 'toy-unused'] });
  assert.deepEqual(receipt.sequence.map(({ id }) => id), ['I1', 'R1', 'D1']);
  assert.deepEqual(receipt.openPromises, [{ id: 'P1', locator: 'toy.md#L3', status: 'open' }]);
  assert.deepEqual(receipt.uncitedKeys, ['toy-unused']);
  assert.equal(receipt.buildReviewed, false);
});

test('discussion retains null and positive findings, including a Chinese conclusion handoff', () => {
  const results = [
    { id: 'primary', role: 'primary', outcome: 'null', locator: '结果1#主结果', sample: '所观察的三块板', value: 0, unit: '块' },
    { id: 'secondary', role: 'secondary', outcome: 'positive', locator: '结果2#次要结果', sample: '所观察的三块板', value: 2, unit: '块' },
  ];
  const conclusion = { questionId: '排布对用量的影响', findings: structuredClone(results), inferenceScope: '所观察的三块板',
    limitation: { cause: '取样范围窄，且无随访样本', weakenedInference: '无法判断是否适用于其他板，也不能推断效果是否持久' },
    priorComparisonLimit: '先前记录使用宽板，不能直接与本次小板的结果比较',
    followUp: { status: 'future-work', description: '在另三块宽板上按同一规则复测' },
    prose: '对于排布对用量的影响，三块板的主结果没有差异（结果1：0块），次要结果多2块（结果2）。先前记录使用宽板，不能直接比较。本次取样窄且无随访，无法推断其他板或更长时间的情况。未来可在另三块宽板上按同一规则复测。',
  };
  const input = { questionId: conclusion.questionId, results, conclusion };
  assert.deepEqual(discussionHandoff(input), []);
  conclusion.findings.shift();
  conclusion.inferenceScope = '所有板';
  conclusion.followUp.status = 'completed';
  assert.deepEqual(discussionHandoff(input), [
    'result-omitted-or-changed:primary', 'scope-exceeds-sample', 'follow-up-not-proposed',
  ]);
});

test('family routing reports separate release, identifier, population and denominator blockers', () => {
  assert.deepEqual(reportingCrosswalk({ family: 'case', indirectIdentifiers: 'rare-role-and-date', writtenRelease: 'pending' }), {
    family: 'case', blockers: ['written-release-unresolved', 'indirect-identifier-review-open'], complianceVerdict: null,
  });
  const trial = { family: 'trial', flow: { randomized: 50, analyzed: 47 }, analysisPopulation: 'complete toy records' };
  assert.deepEqual(reportingCrosswalk({ ...trial, analysisDenominator: 50 }), {
    family: 'trial', blockers: ['analysis-denominator-does-not-match-flow.analyzed'], complianceVerdict: null,
  });
  assert.deepEqual(reportingCrosswalk({ ...trial, analysisPopulation: null }).blockers, [
    'analysis-population-missing', 'analysis-denominator-missing-or-invalid',
  ]);
  assert.deepEqual(reportingCrosswalk({ ...trial, analysisDenominator: 47 }).blockers, []);
});

test('Markdown preview only removes selected prose-gap padding and is idempotent', () => {
  const lines = ['---', 'title: 中英 tile draft', '  ', '---', 'Count $x + 1$ [@toy-note].', ' \t ',
    '这是第二段。  ', '~~~text', ' x = 1  ', '  ', '~~~', '$$', 'a + b', '  ', '$$', ''];
  const source = lines.join('\r\n');
  const result = normalizationPreview({ format: 'markdown', source, proseBlankLines: [6] });
  assert.deepEqual(result.changedLines, [6]);
  lines[5] = '';
  assert.equal(result.preview, lines.join('\r\n'));
  assert.deepEqual(normalizationPreview({ format: 'markdown', source: result.preview, proseBlankLines: [6] }),
    { status: 'preview', preview: result.preview, changedLines: [] });
  for (const protectedLine of [3, 10, 14]) assert.throws(() => normalizationPreview({ format: 'markdown', source,
    proseBlankLines: [protectedLine] }), /blank prose gaps/);
  const word = Buffer.from('fictional opaque Word fixture');
  assert.deepEqual(normalizationPreview({ format: 'docx-tracked-changes', source: word, proseBlankLines: [] }),
    { status: 'unsupported-format', preview: word, changedLines: [] });
});

test('staged venue cap and theory-only section order retain notation without measurements', () => {
  const stagedVenue = { revision: 'toy-template-v1', cap: 600 };
  const notation = [{ id: 'board-count', token: 'n', introducedIn: 'definition' }];
  const sections = [
    { id: 'definition', dependsOn: [], mode: 'definition', measuredResultIds: [], symbols: [{ id: 'board-count', token: 'n' }] },
    { id: 'derivation', dependsOn: ['definition'], mode: 'derivation', measuredResultIds: [], symbols: [{ id: 'board-count', token: 'n' }] },
    { id: 'implication', dependsOn: ['derivation'], mode: 'theoretical-implication', measuredResultIds: [], symbols: [] },
  ];
  const planSections = sections.map(({ id }, i) => ({ id, words: [150, 270, 180][i] }));
  const checkedPlan = { wordBudget: 600, allocatedWords: planSections.reduce((sum, section) => sum + section.words, 0), sections: planSections };
  const input = { stagedVenue, checkedPlan, sections, notation };
  assert.deepEqual(theoryBlueprint(input), []);
  sections[1].symbols[0].token = 'm';
  sections[2].measuredResultIds.push('invented');
  assert.deepEqual(theoryBlueprint({ ...input, stagedVenue: { ...stagedVenue, cap: 599 } }), [
    'venue-cap-mismatch', 'notation-drift:derivation:board-count', 'non-theoretical-evidence:implication',
  ]);
});
