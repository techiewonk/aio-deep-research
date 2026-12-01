import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const drafting = new URL('../../skills/research-manuscript-drafting/', import.meta.url);
const verifier = fileURLToPath(new URL('scripts/verify-copyedit.mjs', drafting));
const asset = new URL('assets/revision-locked-copyedit-replay.md', drafting);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const snapshot = lines => Buffer.from(`${lines.join('\n')}\n`);
const pins = {
  sample: ['7bd517fbdfe75531e29eb2e81f927272a2db59226ca5a2ee962a0ba032db64dc', '92d1ae99dd08348891cf9bff67a38b74b47213c6fad22b84d9e07b5491f43964'],
  equation: ['ce7c94e57f5dca49bb43f4f0b5c2e3cee695f8c44925d5c927caeaa162ee81fb', '9400b8de109fed84463d8f66a12937a7f30912d28b453a17eb5906cdcaa407b0', 'ba52bbaecabb1469ef7a7a041e63ea590ccc0a6d99df0f7eaaa88c327b9204d4'],
  anchors: ['54b84e71f8a1e2d5c2bfaa0ceb8804f2fa26ba2d01abe490c4c95ab2397fbefb', 'c32806019cdf75a24a2f3da7bd261003f2e54b1f5d6b384f85e1bfda0b865287'],
  'caveat-opener': ['7d5db1909554b70d928ae2892b87abccdd21830a034493da5bf2c71dbe7a9607', '6d723a133fddda0d127c250816f95db61c966df7f1867f7685a8881ee82417e0'],
  navigation: ['2cc8506a9519bf043add32794a2d8f6624617e33ec7d519699af185864cf528a', '3077297f16f71995360d15c295e567eadeb737056ba4fbfb562ffe707cce13f8'],
  venue: ['939454c5b8e8d0591c9cbab7465b95b611a3f4722fb5c182a1b7981530c5248d', '3a1957c3857168eee758865f9b4d87eaa89ec1dfba04877380b97cb5d37189d2'],
  spelling: ['41a4cd80ddd47e506ad45549d4d134e1289a7dcf701d28af6e48cc280001094e', 'ba4254194eef9a82627add36f0d94f4ae21cab5989aa1d83f376af64bd326c17'],
  chinese: ['04100cde7993d71e971202844c48f124d6bcd267e6edd9c98f40197b2c793cb4', 'a4bda7e33cc64433304f82787270fbc05805f8ea8295871cb872c31c66f90e8e'],
  confidence: ['51a5654d7210564b5379719a2ddcea611075790fccd2196cdea69c118c424372', 'a9d1ed19f01efc82f2065863b97b96d3d3632aed3e3c99f9630cd6e7e4d538e0'],
  register: ['797846c4adb7c13a7bf08d230d0a86e28afe43d23a4ae1fd4194d875912a455e', 'b21ac07cbc33cd09770e48819c0491b61bac801fa263f8ff0477c02c02ef10e6'],
};

const info = lstatSync(asset);
assert.ok(info.isFile() && info.size <= 16 * 1024);
const doc = readFileSync(asset);
assert.equal(doc.length, info.size);
assert.equal(sha(doc), '362f00b24faeaeaf4b91c7dc8e851c8b00753231bb3efaffa00e09091f74effc');
const cases = [...new TextDecoder('utf-8', { fatal: true }).decode(doc).matchAll(/^```json\n([\s\S]*?)\n```$/gm)]
  .map(([, json]) => JSON.parse(json));
assert.deepEqual(cases.map(f => f.id), Object.keys(pins));

function unique(bytes, before) {
  assert.ok(before.length);
  const start = bytes.indexOf(before);
  assert.notEqual(start, -1, before);
  assert.equal(bytes.lastIndexOf(before), start, before);
  return { start, end: start + Buffer.byteLength(before), before };
}

function locate(lines, [line, before]) {
  const span = unique(Buffer.from(lines[line - 1]), before);
  const offset = lines.slice(0, line - 1).reduce((sum, text) => sum + Buffer.byteLength(text) + 1, 0);
  return { start: offset + span.start, end: offset + span.end, before };
}

function replace(bytes, { start, end }, after) {
  return Buffer.concat([bytes.subarray(0, start), Buffer.from(after), bytes.subarray(end)]);
}

function checkBytes(t, source) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-review-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = ['source.md', 'candidate.md', 'worklist.json'].map(name => join(dir, name));
  return (candidate, edits, protectedSpan, findings, candidateSha256 = sha(candidate)) => {
    const sourceSha256 = sha(source);
    const worklist = Buffer.from(JSON.stringify({ kind: 'scoped-copyedit-worklist', schemaVersion: 1,
      sourceSha256, candidateSha256, edits, ...(protectedSpan && { protectedSpan }) }));
    const inputs = [source, candidate, worklist];
    inputs.forEach((bytes, i) => {
      assert.ok(bytes.length > 0 && bytes.length <= 4096);
      writeFileSync(paths[i], bytes);
    });
    const run = spawnSync(process.execPath, [verifier, ...paths], {
      encoding: 'utf8', timeout: 10000, maxBuffer: 32 * 1024, windowsHide: true,
    });
    if (run.error) throw run.error;
    assert.equal(run.stderr, '');
    const blocked = findings.length > 0;
    assert.equal(run.status, Number(blocked));
    const { limits, ...report } = JSON.parse(run.stdout);
    assert.ok(limits.includes('No author authentication, semantic claim review'));
    assert.deepEqual(report, { schemaVersion: 1, sourceSha256, candidateSha256: sha(candidate),
      worklistSha256: sha(worklist), counts: { approved: edits.length, declined: 0, pending: 0 }, findings,
      status: blocked ? 'not-ready' : 'declared-copyedits-match' });
    inputs.forEach((bytes, i) => assert.deepEqual(readFileSync(paths[i]), bytes));
  };
}

const outside = { code: 'candidate-outside-approved-edits' };
const tokenDrift = { code: 'protected-document-tokens-changed' };
const wordCount = bytes => bytes.toString('utf8').trim().split(/\s+/u).length;

// Queries and protected excerpts are prepared, not discovered by a language or notation detector.
function openQuery(lines, query) {
  const [line, excerpt, question, disposition] = query;
  const span = locate(lines, [line, excerpt]);
  assert.equal(disposition, 'open');
  assert.ok(question.includes('?'));
  return span;
}

const review = {
  sample(f) {
    for (const lines of [f.source, f.candidate]) {
      locate(lines, [1, 'paper tally covered only the shaded benches']);
      locate(lines, [1, 'Wet mornings were not observed.']);
    }
  },
  equation(f, { candidate, check, edits }) {
    for (const lines of [f.source, f.candidate]) locate(lines, [2, '$m v$ [@mock:cart]']);
    // Even a falsely approved style worklist cannot change either protected literal.
    for (const [i, [before, after]] of f.refuse.entries()) {
      const id = i === 0 ? 'formula' : 'citekey';
      const rogue = { id, ...locate(f.source, [2, before]), after, decision: 'approved' };
      check(replace(candidate, unique(candidate, before), after), [...edits, rogue], undefined,
        [{ editId: id, code: 'protected-tokens-changed' }, tokenDrift]);
    }
    const equation = f.equationReview;
    const proposal = snapshot(equation.candidate);
    assert.equal(sha(proposal), pins.equation[2]);
    const authorized = locate(f.candidate, equation.authorizedSpan); // authorization is against the style candidate
    assert.deepEqual(proposal, replace(candidate, authorized, '$m v + q$'));
    for (const location of equation.defined) locate(equation.candidate, location);
    assert.deepEqual(equation.defined, [[1, '$m$'], [1, '$v$']]);
    assert.deepEqual(equation.query.slice(0, 2), [2, 'q']);
    const query = openQuery(equation.candidate, equation.query);
    assert.ok(query.start >= authorized.start && query.end <= authorized.start + Buffer.byteLength('$m v + q$'));
  },
  anchors(f, { bad }) {
    // Each anchor is individually located under its declared H3, not just in a document-wide list.
    for (const lines of [f.source, f.candidate]) {
      for (const [headingLine, heading, citations] of f.h3) {
        assert.equal(lines[headingLine - 1], heading);
        for (const citation of citations) {
          assert.equal(citation[0], headingLine + 1);
          locate(lines, citation);
        }
      }
    }
    const moved = bad[0].toString('utf8').split('\n');
    assert.equal(moved[0], f.h3[0][1]);
    assert.equal(moved[2], f.h3[1][1]);
    assert.ok(!moved[1].includes('[@mock:panel]'));
    const panel = locate(moved, [4, '[@mock:panel]']);
    const baseline = locate(moved, [4, '[@mock:baseline]']);
    assert.ok(panel.end < baseline.start); // same global order, wrong local owner
    assert.equal(moved[4], f.source[4]);
    assert.equal(f.refuse[0][2], 'Panel citation moved to Spare bench despite an unchanged bibliography.');
  },
  'caveat-opener'(f, { edits }) {
    for (const line of [1, 3]) assert.ok(f.source[line - 1].startsWith('A limitation is that '));
    assert.equal(f.candidate[0], f.source[0]);
    assert.deepEqual(edits.map(({ start, end }) => [start, end]), [[102, 153]]);
    for (const lines of [f.source, f.candidate]) {
      locate(lines, [3, 'the readings ended at dusk']);
      locate(lines, [3, 'night readings are unknown [@mock:dusk]']);
    }
  },
  navigation(f, { edits }) {
    assert.deepEqual(f.edits.map(([line]) => line), [2]);
    assert.equal(edits[0].before, 'This section describes the checks. This section outlines the checks below. ');
    assert.deepEqual(f.candidate.slice(2), f.source.slice(2));
  },
  venue(f, { source, candidate, bad }) {
    const { cap, before, after, claims } = f.venue;
    assert.deepEqual([wordCount(source), wordCount(candidate), cap], [before, after, 15]);
    assert.ok(before > cap && after <= cap);
    assert.deepEqual(claims.map(([id]) => id), ['shelf-speed', 'empty-trays']);
    for (const [, line, text] of claims) {
      locate(f.candidate, [line, text]);
      locate(f.source.map(line => line.toLowerCase()), [line, text.toLowerCase()]);
    }
    assert.ok(f.edits[0][3].includes('shelf-speed') && f.edits[1][3].includes('empty-trays'));
    openQuery(f.candidate, f.query);
    assert.equal(wordCount(bad[0]), cap); // still refused: fitting the venue cap is not approval
  },
  spelling(f) {
    assert.deepEqual(f.edits.map(([, before, after]) => [before, after]), [['analyzed', 'analysed'], ['color', 'colour']]);
    assert.deepEqual(f.candidate.slice(1), f.source.slice(1));
    for (const lines of [f.source, f.candidate]) locate(lines, [1, 'sodium chloride as the reference']);
    openQuery(f.candidate, f.query);
  },
  chinese(f, { edits }) {
    assert.deepEqual(edits.map(({ start, end }) => [start, end]), [[0, 21], [61, 82]]);
    for (const lines of [f.source, f.candidate]) locate(lines, [1, '热电偶在室温下记录了 18 °C。']);
    assert.deepEqual(f.candidate.slice(1), f.source.slice(1));
  },
  confidence(f) {
    assert.deepEqual(f.lock, [1, '4 ms (95% CI 1–7 ms)']);
    locate(f.candidate, f.lock);
    assert.equal(f.candidate[1], f.source[1]);
    assert.deepEqual(f.query.slice(0, 2), [2, 'PT']);
    openQuery(f.candidate, f.query);
  },
  register(f) {
    assert.deepEqual(f.edits[0].slice(0, 3), [1, f.source[0], f.candidate[0]]);
    assert.equal(f.candidate[1], 'The log records the event order but no elapsed time.');
    assert.equal(f.candidate[1], f.source[1]);
    assert.ok(f.refuse[0][1].includes('five minutes'));
  },
};

for (const f of cases) test(`original prepared-reviewer replay: ${f.id}`, t => {
  const source = snapshot(f.source);
  const candidate = snapshot(f.candidate);
  const [sourcePin, candidatePin] = pins[f.id];
  assert.equal(sha(source), sourcePin);
  assert.equal(sha(candidate), candidatePin);
  const edits = f.edits.map(([line, before, after, rationale], i) => {
    assert.ok(rationale.trim());
    return { id: `edit-${i + 1}`, ...locate(f.source, [line, before]), after, decision: 'approved' };
  });
  const lock = f.lock && locate(f.source, f.lock);
  const check = checkBytes(t, source);
  check(candidate, edits, lock, [], candidatePin);
  const bad = f.refuse.map(([before, after, rationale]) => {
    assert.ok(rationale.trim());
    const attempted = replace(candidate, unique(candidate, before), after);
    const tokenFindings = f.id === 'equation' ? [tokenDrift] : [];
    // Refresh even the negative target pin; refusal is about the pinned edit decisions, not stale metadata.
    check(attempted, edits, lock, [outside, ...tokenFindings]);
    return attempted;
  });
  if (lock) {
    const [before, after] = f.refuse[0];
    const rogue = { id: 'forced', ...unique(source, before), after, decision: 'approved' };
    const forced = [...edits, rogue].sort((a, b) => a.start - b.start);
    check(bad[0], forced, lock, [{ editId: 'forced', code: 'protected-span-overlap', start: lock.start, end: lock.end }]);
  }
  review[f.id](f, { source, candidate, edits, check, bad });
});

test('revision lock: line-ending drift cannot inherit the prepared approval', t => {
  const f = cases[0];
  const check = checkBytes(t, snapshot(f.source));
  const [line, before, after] = f.edits[0];
  check(Buffer.from(`${f.candidate.join('\r\n')}\r\n`),
    [{ id: 'edit-1', ...locate(f.source, [line, before]), after, decision: 'approved' }], locate(f.source, f.lock),
    [{ code: 'revision-mismatch' }, outside], pins.sample[1]);
});
