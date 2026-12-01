import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const skill = new URL('../../skills/research-manuscript-drafting/', import.meta.url);
const source = new URL('assets/multilingual-section-review-and-bridge.md', skill);
const assetBytes = readFileSync(source);
const asset = assetBytes.toString('utf8').replaceAll('\r\n', '\n');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const cites = text => text.match(/\[@[a-z-]+\]/g) ?? [];

function block(id) {
  const start = '```text ' + id + '\n';
  const parts = asset.split(start);
  assert.equal(parts.length, 2, `unique block ${id}`);
  const end = parts[1].indexOf('\n```');
  assert.notEqual(end, -1, `closed block ${id}`);
  return parts[1].slice(0, end);
}

function fixture(id) {
  const draft = block(`draft-${id}`);
  const rows = new Map();
  for (const line of draft.split('\n')) {
    if (!line || line.startsWith('### ')) continue;
    const match = /^([A-Z]\d+) \| (.+)$/.exec(line);
    assert.ok(match, `bad locator row: ${line}`);
    assert.ok(!rows.has(match[1]), `duplicate locator ${match[1]}`);
    rows.set(match[1], match[2]);
  }
  const afterDraft = asset.split(draft + '\n```\n')[1];
  return { draft, rows, review: afterDraft.split('\n## ')[0] };
}

function at(rows, id, excerpt) {
  assert.ok(rows.get(id)?.includes(excerpt), `expected ${id} to contain ${excerpt}`);
}

test('English original: three located claims with dispositions and one author question', () => {
  const { rows, review } = fixture('en');
  at(rows, 'A1', 'for a year');
  at(rows, 'I1', 'more intact tiles than smooth trays');
  at(rows, 'I2', 'started with eight tiles');
  at(rows, 'R1', 'at one week: grooved 6/8; smooth 4/8');
  at(rows, 'M1', 'each contained eight tiles');
  const claims = [...review.matchAll(/^\| ([A-Z]\d+) \| (.*?) \| (.*?) \|$/gm)];
  assert.deepEqual(claims.map(([, id, disposition]) => [id, disposition]), [
    ['A1', 'Withhold'], ['I1', 'Keep within the observed tray comparison'], ['I2', 'Keep'],
  ]);
  assert.match(claims[0][3], /no one-year observation/);
  assert.match(claims[1][3], /^R1, intact tile count at one week \(6\/8 versus 4\/8\)/);
  assert.match(claims[2][3], /^M1, initial allocation/);
  assert.deepEqual(review.match(/^Author question: .+$/gm), [
    'Author question: Was there a one-year count, and if so, where are its observation date and group denominators reported?',
  ]);
});

test('Chinese original: opening claims, paragraph roles, group drift and metric rationale', () => {
  const { rows, review } = fixture('zh');
  at(rows, 'A1', '完好保存一年');
  at(rows, 'I1', '与光面托盘相比');
  at(rows, 'M1', '带槽托盘与光面托盘');
  at(rows, 'R1', '带槽托盘 6，布垫托盘 4');
  for (const id of ['I2', 'R1']) at(rows, id, '一周完好陶片数');
  assert.match(review, /A1（摘要：长期终点承诺）/);
  assert.match(review, /I1（引言：组间结果主张）.*I1 和 M1 的对照组是光面托盘，R1 的对照组却是布垫托盘/);
  assert.match(review, /I2（引言：说明评价指标）.*没有说明为何选择完好数量而不是完好比例/);
  assert.match(review, /I3（引言：无关段落）/);
});

test('Spanish original: locate the missing introduction endpoint and missing ablation', () => {
  const { rows, review } = fixture('es');
  at(rows, 'A1', 'durante un año');
  at(rows, 'I1', 'a una semana');
  assert.ok(![...rows].some(([id, text]) => id.startsWith('I') && text.includes('un año')));
  at(rows, 'I2', 'La bandeja ranurada incluye una almohadilla; la bandeja lisa no');
  at(rows, 'R1', 'Recuento de fichas intactas a una semana: ranurada con almohadilla 6; lisa sin almohadilla 4');
  at(rows, 'C1', 'La almohadilla explica la diferencia');
  assert.ok(![...rows].some(([id, text]) => id.startsWith('R') && text.includes('ranurada sin almohadilla')));
  assert.match(review, /A1 .* falta ese desenlace en I1 .* R1 solo contiene la métrica «Recuento de fichas intactas a una semana»/);
  assert.match(review, /C1 .* R1 no incluye una ablación: falta la misma bandeja ranurada sin almohadilla, medida a una semana con el mismo recuento/);
});

for (const [id, endpoint, observed, tangent, endpointFinding, tangentFinding] of [
  ['en', 'for a year', 'at one week', 'cabinet in the hallway', /A1 .* Withhold .* no one-year observation/, /I3 is irrelevant/],
  ['zh', '保存一年', '一周', '走廊的柜子', /A1.*R1 只记录一周，未测量一年/, /I3（引言：无关段落）/],
  ['es', 'durante un año', 'a una semana', 'armario del pasillo', /A1 .*R1 .*no respalda A1/, /I3 \(introducción, digresión\)/],
]) {
  test(`${id} consolidated: locate unsupported endpoint and tangent, retain draft citations`, () => {
    const { draft, rows, review } = fixture(id);
    at(rows, 'A1', endpoint);
    at(rows, 'I3', tangent);
    const results = [...rows].filter(([locator]) => locator.startsWith('R'));
    assert.deepEqual(results.map(([locator]) => locator), ['R1']);
    at(rows, 'R1', observed);
    assert.ok(!rows.get('R1').includes(endpoint));
    assert.match(review, endpointFinding);
    assert.match(review, tangentFinding);
    assert.deepEqual(cites(draft), ['[@toy-archive]', '[@toy-log]']);
    at(rows, 'A1', '[@toy-archive]');
    at(rows, 'I2', '[@toy-log]');
    assert.deepEqual(readFileSync(source), assetBytes);
  });
}

test('bridge consolidated: locate non sequitur and retain both distinct test conditions', () => {
  const { draft, rows, review } = fixture('bridge');
  at(rows, 'D1', 'dry-room trial, clay tiles were counted after seven days');
  at(rows, 'W1', 'superior in every room');
  at(rows, 'W2', 'damp-room trial, clay tiles were counted after two days');
  assert.match(draft, /### H3-dry[^\n]*\nD1 .*\n\n### H3-damp[^\n]*\nW1 .*\nW2 /);
  assert.match(review, /`H3-dry\/D1` to `H3-damp\/W1` is a non sequitur/);
  assert.match(review, /dry-room count at seven days and damp-room count at two days do not establish superiority/);
  const proposal = block('bridge-proposal');
  assert.match(proposal, /dry-room trial counted tiles at seven days; .* damp-room count at two days/);
  assert.doesNotMatch(proposal, /superior/);
});

const scratch = process.env.FRAGMENT_157317EE0AA2BB20_SCRATCH;

test('bridge original: exact adjacency proposal, no default insertion, explicit preview, declined claim blocked', {
  skip: !scratch && 'Set FRAGMENT_157317EE0AA2BB20_SCRATCH to trusted local scratch for the preview replay',
}, () => {
  assert.ok(isAbsolute(scratch) && !/^[\\/]{2}/.test(scratch), 'expected an absolute local scratch path');
  const { draft, rows, review } = fixture('bridge');
  assert.match(review, /`H3-dry` → `H3-damp`/);
  assert.match(review, /Record the first as proposal `bridge-condition`, anchored after D1, with D1 and W2 as its evidence/);
  assert.match(review, /Decline `bridge-cold`: neither subsection reports a cold-room comparison/);
  const proposal = block('bridge-proposal');
  const declined = block('bridge-declined');
  assert.match(declined, /reduce breakage in cold rooms/);
  assert.doesNotMatch(draft, /cold rooms/);
  const anchor = `D1 | ${rows.get('D1')}`;
  const base = Buffer.from(draft);
  const start = base.indexOf(anchor);
  const end = start + Buffer.byteLength(anchor);
  assert.ok(start >= 0 && base.indexOf(anchor, end) === -1);
  const after = `${anchor}\n\n${proposal}`;
  const local = Buffer.concat([base.subarray(0, start), Buffer.from(after), base.subarray(end)]);
  const plan = JSON.stringify({ schemaVersion: 1, proposals: [
    { id: 'bridge-condition', origin: 'local', start, end, before: anchor, after },
  ] });
  const dir = mkdtempSync(join(scratch, 'fragment-157317ee0aa2bb20-'));
  try {
    const args = Object.entries({ base, local, collaborator: base, plan }).flatMap(([name, bytes]) => {
      const path = join(dir, name);
      writeFileSync(path, bytes, { flag: 'wx' });
      return [path, sha(bytes)];
    });
    const checker = fileURLToPath(new URL('scripts/check-frozen-edit-preview.mjs', skill));
    function run(...selection) {
      const result = spawnSync(process.execPath, [checker, ...args, ...selection], {
        cwd: dir, maxBuffer: 65536, timeout: 5000,
      });
      assert.ifError(result.error);
      return { ...result, report: JSON.parse(result.stderr.toString('utf8')) };
    }
    const inspection = run('--inspect');
    assert.equal(inspection.status, 0);
    assert.deepEqual(inspection.report.matched.map(({ id }) => id), ['bridge-condition']);
    assert.equal(inspection.stdout.length, 0);
    const noSelection = run('--preview');
    assert.equal(noSelection.status, 0);
    assert.deepEqual(noSelection.stdout, base);
    assert.deepEqual(noSelection.report.applied, []);
    const selected = run('--preview', 'bridge-condition');
    assert.equal(selected.status, 0);
    assert.deepEqual(selected.stdout, local);
    assert.deepEqual(selected.report.applied, ['bridge-condition']);
    const preview = selected.stdout.toString('utf8');
    assert.ok(preview.includes(`${anchor}\n\n${proposal}\n\n### H3-damp`));
    assert.ok(preview.includes(`W1 | ${rows.get('W1')}`));
    assert.deepEqual(cites(preview), ['[@toy-dry]', '[@toy-damp]']);
    assert.ok(!preview.includes(declined));
    const rejected = run('--preview', 'bridge-condition', 'bridge-cold');
    assert.equal(rejected.status, 1);
    assert.equal(rejected.stdout.length, 0);
    assert.deepEqual(rejected.report.issues, [{ code: 'unknown-selection', id: 'bridge-cold' }]);
    assert.deepEqual(readFileSync(args[0]), base);
    assert.deepEqual(readFileSync(source), assetBytes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
