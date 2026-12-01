import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const verifier = fileURLToPath(new URL('./verify-copyedit.mjs', import.meta.url));
const maxBytes = 1024 * 1024;
const upper = /^[A-Z][A-Z0-9]{1,11}$/;
const exact = (pattern, text) => typeof text === 'string' && pattern.exec(text)?.[0] === text;
const words = text => [...text.matchAll(/\S+/gu)].length;
const bytes = text => Buffer.byteLength(text);
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function pinned(path, expected) {
  if (!exact(/^[a-f0-9]{64}$/, expected)) throw new Error('Expected a full lowercase SHA-256 pin.');
  if (!lstatSync(path).isFile()) throw new Error('Select regular review files.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let data;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('Review files must be regular and no larger than 1 MiB.');
    const buffer = Buffer.alloc(stat.size + 1);
    let n = 0;
    while (n < buffer.length) {
      const read = readSync(fd, buffer, n, buffer.length - n, null);
      if (!read) break;
      n += read;
    }
    if (n !== stat.size) throw new Error('Review file changed size while reading.');
    data = buffer.subarray(0, n);
  } finally { closeSync(fd); }
  if (createHash('sha256').update(data).digest('hex') !== expected) throw new Error('Exact-byte SHA-256 mismatch.');
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data);
}

function capValue(value) {
  const cap = Number(value);
  if (!exact(/^[1-9][0-9]*$/, value) || !Number.isSafeInteger(cap)) throw new Error('Supply a positive integer word cap.');
  return cap;
}

function record(rows, text, index, before, after, code, disposition) {
  if (rows.length === 256) throw new Error('Too many diagnostics; select a smaller passage.');
  const start = bytes(text.slice(0, index));
  rows.push({ code, start, end: start + bytes(before), before, after, disposition });
}

function audit([passagePath, passageSha256, abstractPath, abstractSha256, capText, expansion, acronym]) {
  const cap = capValue(capText);
  if (expansion.length > 120 || !exact(/^[A-Za-z]+(?: [A-Za-z]+)+$/, expansion) || !exact(upper, acronym)) {
    throw new Error('Supply a literal multiword expansion and preferred uppercase acronym.');
  }
  const passage = pinned(passagePath, passageSha256);
  const abstract = pinned(abstractPath, abstractSha256);
  const diagnostics = [];
  for (const hit of passage.matchAll(/\b([A-Za-z]+)(?:[ \t]+\1\b)+/giu)) {
    record(diagnostics, passage, hit.index, hit[0], hit[1], 'adjacent-repetition', 'suggested');
  }
  const definitions = new RegExp(`\\b${escape(expansion)} \\(([A-Z][A-Z0-9]{1,11})\\)`, 'g');
  for (const hit of passage.matchAll(definitions)) if (hit[1] !== acronym) {
    const index = hit.index + expansion.length + 2;
    record(diagnostics, passage, index, hit[1], acronym, 'acronym-drift', 'suggested');
  }
  return { status: 'audit-only', passageSha256, abstractSha256,
    diagnostics: diagnostics.sort((a, b) => a.start - b.start),
    abstract: { words: words(abstract), cap, overBy: Math.max(0, words(abstract) - cap) } };
}

function trim([sourcePath, sourceSha256, candidatePath, candidateSha256, capText, worklistPath, worklistSha256]) {
  const cap = capValue(capText);
  const source = pinned(sourcePath, sourceSha256);
  const candidate = pinned(candidatePath, candidateSha256);
  const work = JSON.parse(pinned(worklistPath, worklistSha256));
  if (!work?.protectedSpan) throw new Error('Supply a reviewer-selected protectedSpan in the worklist.');
  const child = spawnSync(process.execPath, [verifier, sourcePath, candidatePath, worklistPath], {
    encoding: 'utf8', timeout: 10000, maxBuffer: maxBytes, windowsHide: true,
  });
  if (child.error || !child.stdout || child.stderr || ![0, 1].includes(child.status)) {
    throw new Error('Copyedit verification failed to produce a checkable report.');
  }
  const check = JSON.parse(child.stdout);
  if (check.sourceSha256 !== sourceSha256 || check.candidateSha256 !== candidateSha256 || check.worklistSha256 !== worklistSha256) {
    throw new Error('Copyedit verification did not check the pinned revisions.');
  }
  const sourceWords = words(source);
  const candidateWords = words(candidate);
  const candidateOverBy = Math.max(0, candidateWords - cap);
  const blockers = [
    ...(child.status ? ['copyedit-verification-failed'] : []),
    ...(candidateOverBy ? ['candidate-over-cap'] : []),
  ];
  const blocked = blockers.length > 0;
  return { status: blocked ? 'blocked' : 'candidate-within-cap', sourceSha256, candidateSha256, worklistSha256,
    cap, sourceWords, candidateWords, candidateOverBy,
    remainingWords: blocked ? Math.max(0, sourceWords - cap) : 0,
    retained: blocked ? 'source' : 'candidate', blockers, findings: check.findings };
}

function rules([sourcePath, sourceSha256, profilePath, profileSha256]) {
  const source = pinned(sourcePath, sourceSha256);
  const lines = pinned(profilePath, profileSha256).split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  const [version, agreement, ...terms] = lines;
  if (version !== 'copyedit-rules-v1' || agreement !== 'agreement: on' || terms.length > 32 ||
      terms.some(term => term.length > 100 || !exact(/^compound: [a-z]+ [a-z]+ => (?:technical-term|review)$/, term))) {
    throw new Error('Expected a version 1 rule profile with agreement enabled and up to 32 compound entries.');
  }
  const diagnostics = [];
  const verbs = { is: 'are', was: 'were', has: 'have' };
  for (const hit of source.matchAll(/\bThe (?:counts|values|totals) (is|was|has)\b/dg)) {
    record(diagnostics, source, hit.indices[1][0], hit[1], verbs[hit[1]], 'agreement', 'true-positive');
  }
  const seen = new Set();
  for (const entry of terms) {
    const [phrase, action] = entry.slice('compound: '.length).split(' => ');
    if (seen.has(phrase)) throw new Error('Duplicate compound entry in rule profile.');
    seen.add(phrase);
    const pattern = new RegExp(`\\b${escape(phrase)}\\b`, 'g');
    for (const hit of source.matchAll(pattern)) {
      record(diagnostics, source, hit.index, phrase, phrase.replace(' ', '-'), 'compound-style',
        action === 'technical-term' ? 'false-positive' : 'needs-review');
    }
  }
  return { status: 'rule-review-only', sourceSha256, profileSha256,
    diagnostics: diagnostics.sort((a, b) => a.start - b.start) };
}

try {
  const [mode, ...args] = process.argv.slice(2);
  const report = mode === 'audit' && args.length === 7 ? audit(args)
    : mode === 'trim' && args.length === 7 ? trim(args)
      : mode === 'rules' && args.length === 4 ? rules(args) : null;
  if (!report) throw new Error('Use audit PASSAGE SHA ABSTRACT SHA CAP EXPANSION ACRONYM | trim SOURCE SHA CANDIDATE SHA CAP WORKLIST SHA | rules SOURCE SHA PROFILE SHA.');
  console.log(JSON.stringify(report, null, 2));
  if (report.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a review file.' : error.message);
  process.exitCode = 1;
}
