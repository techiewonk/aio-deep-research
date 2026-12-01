import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyWorkspaceFixture,
  previewWorkspace,
} from '../../../skills/research-intake/scripts/check-create-only-workspace-preview.mjs';

// Open acceptance blockers (guide prose or narrower reusable checks are not a replay):
// S-fcc50d6a23c20473 / 3799a03d: No interview state transition requiring sourced conflict resolution and owned, dated deferrals.
// S-fcc50d6a23c20473 / 4c59c486: No decision interview that selects an eligible fallback and retains the access ruling's source on resume.
// S-fcc50d6a23c20473 / 51cdc317: No interview gate binding a qualifying use-specific locator to the dependent question and retaining the unresolved fallback.
// S-2670c249d2b02699 / 552e30b0: No brief builder linking source exclusions, scope and locator constraints to unresolved coverage before search.
// S-2670c249d2b02699 / 811bae2a: No intake replay tying full-text access denial to an abstract-grounded deliverable subject to the user's cap.
// S-2670c249d2b02699 / 3424ea1a: No route clarification/override and question-to-permitted-outcome handoff retaining unsupported-input gaps.
// S-2c96b798f0feaac7: No proposal handoff attaching distinct lead roles and unresolved mechanism premises to the closest-work revision and narrower claim.
// S-50c927c8f1c54cc7: No mixed PDF/draft/video/revision manifest replay preserving identity separately from extraction and permission status.
// S-bd033d8acbb9e6b0: No novice intake replay that explains leakage, holds on the missing split-policy decision and proposes the observable overlap check.
// S-ccae59638d6b30d2: The phase planner takes a supplied phase and route; it does not bind survey/replication unit dependencies or conditionally propose the query.
// S-928e7094ca23877d / 9b4d15f7: No scoped, freshness-aware profile preview reusing verified fields and requesting only material refreshes.
// S-928e7094ca23877d / a0dea15a: No stage-aware opt-in profile preview deferring optional formatting and asking only about the blocking restriction.
// S-b7521f99eb5dca63 / 00860d65: The fallback ranking does not carry adoption/resource assumptions into an owned recommendation with approval pending.
// S-b7521f99eb5dca63 / d0b9e9a8: No feasibility interview receipt mapping draft-release and breadth findings into separate statuses and first-deliverable consequences.
// S-24bd06c937ba81f1 / bf16feb3: No pinned ordered call trace maintaining an explicit unknown extension edge.
// S-24bd06c937ba81f1 / c63e3ba2: No orientation replay binding the entry and frozen fixture while marking README-only setup unperformed.
// S-24bd06c937ba81f1 / e76543e6: No pinned anchor comparison that distinguishes moved/changed/removed/unknown from supplied revision inventories.

const file = (path, text) => ({ path, kind: 'file', bytes: new TextEncoder().encode(text) });
const template = (path, text) => ({ path, kind: 'file', text });
const directory = (path) => ({ path, kind: 'directory' });
const requiredInput = (path, requiresInput) => ({ path, kind: 'file', requiresInput });

const draft = file('draft.md', '# Held draft\r\nRésumé\n');
const blockedInput = (path, input) => ({ path, reason: 'input-not-held', input });
const titleObservations = [
  { source: 'quarto.yml@toy-r1#L1', title: 'Catalog A' },
  { source: 'manuscript.yml@toy-r1#L1', title: 'Catalog B' },
];
const unitsHeader = { source: 'units.tsv@toy-r1#L1', observed: 'unit\tbad', expected: 'id\tstatus' };
const approvalFor = ({ fixtureId, planSha256 }) => ({
  decision: 'approve-synthetic-additions', fixtureId, planSha256,
});

const cases = [
  {
    name: '4ceb2bd2: conflicting held metadata titles and an unresolved manifest',
    entries: [file('quarto.yml', 'title: Catalog A\n'), file('manuscript.yml', 'title: Catalog B\n')],
    desired: [template('manifest.yml', 'title: null\n')],
    additions: [template('manifest.yml', 'title: null\n')],
    titles: titleObservations,
    notes: [{ kind: 'title-conflict', titles: titleObservations }],
  },
  {
    name: '7583fcd7: approved templates only; preserve raw data and execution state',
    entries: [directory('raw'), file('raw/table.csv', 'id,label\r\n1,Toy\r\n'), directory('runs'),
      file('runs/state.json', '{"state":"held"}\n')],
    desired: [template('workflow.yml', 'steps: []\n'), template('env.yml', 'dependencies: []\n'),
      template('raw/table.csv', 'replacement'), template('runs/state.json', 'replacement'),
      template('raw/extra.csv', 'synthetic'), template('runs/new.json', '{}')],
    protectedRoots: ['raw', 'runs'],
    additions: [template('env.yml', 'dependencies: []\n'), template('workflow.yml', 'steps: []\n')],
    blockers: [{ path: 'raw/extra.csv', reason: 'protected-path' }, { path: 'runs/new.json', reason: 'protected-path' }],
  },
  {
    name: '794c83e7: preview only a missing progress log with README held',
    entries: [file('README.md', '# Existing project\n')],
    desired: [template('README.md', '# Proposed replacement\n'), template('progress.md', '# Progress\n')],
    additions: [template('progress.md', '# Progress\n')],
  },
  {
    name: '7cd953c5: malformed units header and held status remain untouched across passes',
    entries: [file('status.md', 'Waiting on scope\n'), file('units.tsv', 'unit\tbad\n')],
    desired: [template('status.md', 'New status\n'), template('units.tsv', 'id\tstatus\n'),
      template('workspace.yml', 'revision: 1\n')],
    additions: [template('workspace.yml', 'revision: 1\n')],
    unitsHeader,
    notes: [{ kind: 'units-header-mismatch', ...unitsHeader }],
  },
  {
    name: 'd0ddcf44: held skeleton and missing venue style stop at an input blocker',
    entries: [file('skeleton.md', '# Existing skeleton\n')],
    desired: [template('skeleton.md', '# Replacement\n'), requiredInput('venue.sty', 'Approved held venue style')],
    additions: [],
    blockers: [blockedInput('venue.sty', 'Approved held venue style')],
  },
  {
    name: '0f12e221: thesis directories only; flag authority for copying without altering the draft',
    entries: [],
    desired: [directory('styles'), directory('sources'), template('draft.md', '# Replacement\n'),
      requiredInput('styles/venue.sty', 'Separate authority to copy the held style')],
    additions: [directory('sources'), directory('styles')],
    blockers: [blockedInput('styles/venue.sty', 'Separate authority to copy the held style')],
  },
  {
    name: '49bb114a: two exact skeleton additions only after approval; preserve existing log',
    entries: [file('log.md', 'Prior decision\r\n')],
    desired: [template('scope.md', '# Scope\n'), template('log.md', '# Replacement\n'), template('README.md', '# Project\n')],
    additions: [template('README.md', '# Project\n'), template('scope.md', '# Scope\n')],
  },
];

for (const { name, entries, desired, additions, blockers = [], notes = [], ...observations } of cases) {
  test(`create-only workspace ${name}`, () => {
    const input = structuredClone({ fixtureId: name.slice(0, 8), entries: [draft, ...entries], desired, ...observations });
    const before = structuredClone(input);
    const plan = previewWorkspace(input);
    assert.deepEqual(plan.additions, additions);
    assert.deepEqual(plan.blockers, blockers);
    assert.deepEqual(plan.notes, notes);
    assert.deepEqual(previewWorkspace(input), plan);
    assert.deepEqual(input, before);

    const approval = approvalFor(plan);
    assert.throws(() => applyWorkspaceFixture(input), /matching separate fixture approval/);
    assert.throws(() => applyWorkspaceFixture(input, { ...approval, fixtureId: 'other-fixture' }),
      /matching separate fixture approval/);
    const drifted = { ...input, entries: [file(draft.path, 'Different draft bytes\n'), ...input.entries.slice(1)] };
    assert.throws(() => applyWorkspaceFixture(drifted, approval), /matching separate fixture approval/);
    assert.deepEqual(input, before);

    const expectedAdds = additions.map((row) => row.kind === 'file'
      ? { path: row.path, kind: 'file', bytes: Buffer.from(row.text, 'utf8') } : row);
    const applied = applyWorkspaceFixture(input, approval);
    const paths = expectedAdds.map(({ path }) => path);
    assert.deepEqual(applied, { entries: [...before.entries, ...expectedAdds], added: paths, blockers, notes });
    assert.deepEqual(input, before);

    const refreshed = { ...input, entries: applied.entries };
    const second = previewWorkspace(refreshed);
    assert.deepEqual(second.additions, []);
    assert.deepEqual(second.blockers, blockers);
    assert.deepEqual(second.notes, notes);
    if (paths.length) {
      assert.throws(() => applyWorkspaceFixture(refreshed, approval), /matching separate fixture approval/);
    }
    assert.deepEqual(applyWorkspaceFixture(refreshed, approvalFor(second)), {
      entries: [...before.entries, ...additions.map((row) => row.kind === 'file' ? file(row.path, row.text) : row)],
      added: [], blockers, notes,
    });
  });
}
