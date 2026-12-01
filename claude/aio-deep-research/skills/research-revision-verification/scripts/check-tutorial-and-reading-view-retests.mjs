import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const stamp = value => digest(JSON.stringify(value));

export function tutorialRetest(tutorial, target) {
  const exercise = tutorial.exercises.find(row => row.id === target.exercise);
  const aligned = Boolean(exercise && tutorial.objective.id === target.objective &&
    exercise.requires.every(concept => tutorial.objective.teaches.includes(concept)));
  return { ...target, candidate: stamp(tutorial), aligned };
}

export function reviewTutorial(before, candidate, retests = []) {
  const objective = before.objective.id;
  return before.exercises.flatMap(({ id: exercise, requires }) => requires
    .filter(concept => !before.objective.teaches.includes(concept))
    .map(concept => {
      const target = { objective, exercise, concept };
      const expected = tutorialRetest(candidate, target);
      const observations = retests.filter(row => row.exercise === exercise && row.objective === objective &&
        row.concept === concept && row.candidate === expected.candidate);
      const cleared = expected.aligned && observations.length === 1 && observations[0].aligned === true;
      return { ...target, prior: stamp(before), candidate: expected.candidate,
        todo: `Teach ${concept} under ${objective} or remove that prerequisite from ${exercise}; retest ${exercise} against ${objective}.`,
        status: cleared ? 'cleared' : 'open' };
    }));
}

const escape = text => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const cell = (tag, text) => `<${tag}>${escape(text)}</${tag}>`;
const tableRow = (tag, cells) => `<tr>${cells.map(text => cell(tag, text.trim())).join('')}</tr>`;

function readingBlocks(markdown) {
  const blocks = [];
  const sections = new Set();
  let tables = 0;
  for (const group of markdown.trim().split(/\r?\n\r?\n/)) {
    const lines = group.split(/\r?\n/);
    let match;
    if (lines.length === 1 && (match = /^## ([a-z][a-z0-9-]*)$/.exec(group))) {
      if (sections.has(match[1])) throw new Error('Duplicate section');
      sections.add(match[1]);
      blocks.push(['section', `<h2 id="${match[1]}">${match[1]}</h2>`]);
    } else if (lines.length === 1 && (match = /^> (Warning|Limitation): (.+)$/.exec(group))) {
      blocks.push(['caution', `<blockquote>${escape(`${match[1]}: ${match[2]}`)}</blockquote>`]);
    } else if (lines.length === 1 && (match = /^\[([^\]]+)\]\(#([a-z][a-z0-9-]*)\)$/.exec(group))) {
      blocks.push(['anchor', `<p><a href="#${match[2]}">${escape(match[1])}</a></p>`, match[2]]);
    } else if (lines.length === 1 && (match = /^Code: `([a-z0-9][a-z0-9/._-]*@[a-z0-9-]+:[1-9][0-9]*)`$/.exec(group))) {
      blocks.push(['locator', `<p>Code: <code>${match[1]}</code></p>`, match[1]]);
    } else if (lines.length >= 3 && lines.every(line => /^\|.+\|$/.test(line))) {
      const [head, divider, ...data] = lines.map(line => line.slice(1, -1).split('|'));
      if (head.length < 2 || !divider.every(value => /^\s*-{3,}\s*$/.test(value)) ||
        [divider, ...data].some(row => row.length !== head.length)) throw new Error('Invalid fixture table');
      tables++;
      blocks.push(['table', `<table><thead>${tableRow('th', head)}</thead><tbody>${data.map(row => tableRow('td', row)).join('')}</tbody></table>`]);
    } else {
      throw new Error('Unsupported fixture Markdown block');
    }
  }
  if (!sections.size || tables > 1) throw new Error('Expected one or more sections and at most one table');
  return { blocks, sections };
}

const prefix = '<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>Offline review</title></head>\n<body>';
const suffix = '</body>\n</html>\n';
const digestLine = markdown => `<p>Source SHA-256: <code>${digest(markdown)}</code></p>`;

export function renderReadingView(markdown) {
  const { blocks } = readingBlocks(markdown);
  return [prefix, digestLine(markdown), ...blocks.map(([, html]) => html), suffix].join('\n');
}

// The view is data, never opened or executed. This checks the renderer's exact, restricted HTML shape.
export function checkReadingView(markdown, html, outputSha256, currentLocators = []) {
  const { blocks, sections } = readingBlocks(markdown);
  const digestMatches = digest(html) === outputSha256;
  const findings = digestMatches ? [] : ['output-digest-mismatch'];
  const hasFrame = html.startsWith(`${prefix}\n`) && html.endsWith(`\n${suffix}`);
  if (!hasFrame) return { digestMatches, status: 'fail', findings: [...findings, 'invalid-view-frame'] };
  const [sourceLine, ...actual] = html.slice(prefix.length + 1, -(suffix.length + 1)).split('\n');
  if (sourceLine !== digestLine(markdown)) findings.push('source-digest-mismatch');
  for (const [kind, expected, locator] of blocks) {
    if (kind === 'anchor') {
      if (!actual.includes(expected) || !sections.has(locator) || !actual.includes(`<h2 id="${locator}">${locator}</h2>`)) findings.push('broken-section-anchor');
    } else if (kind === 'locator') {
      if (!actual.includes(expected) || !currentLocators.includes(locator)) findings.push('stale-code-locator');
    } else if (!actual.includes(expected)) {
      findings.push(`${kind}-missing-or-changed`);
    }
  }
  const expectedLines = blocks.map(([, line]) => line);
  if (actual.some(line => !expectedLines.includes(line)) || (findings.length === 0 && actual.join('\n') !== expectedLines.join('\n'))) {
    findings.push('unexpected-view-content');
  }
  return { digestMatches, status: findings.length ? 'fail' : 'pass', findings: [...new Set(findings)] };
}

export function correctionMatrix(reports, candidate, fixture, retests) {
  const candidateSha256 = digest(candidate);
  const fixtureSha256 = digest(fixture);
  const roots = [...new Set(reports.flatMap(report => report.symptoms.map(row => row.root)))];
  const checks = new Map(roots.map(root => {
    const matches = retests.filter(row => row.root === root && row.candidateSha256 === candidateSha256 &&
      row.fixtureSha256 === fixtureSha256);
    const result = matches.length !== 1 ? 'unverified' : matches[0].passed === true ? 'pass' : 'fail';
    return [root, result];
  }));
  return { candidateSha256, fixtureSha256, roots: Object.fromEntries(checks), reports: reports.map(report => {
    if (!report.symptoms.length) throw new Error('Report needs at least one symptom');
    const symptoms = report.symptoms.map(row => ({ ...row, status: checks.get(row.root) === 'pass' ? 'cleared' : 'open' }));
    const cleared = symptoms.filter(row => row.status === 'cleared').length;
    return { id: report.id, symptoms, status: cleared === symptoms.length ? 'cleared' : cleared ? 'partial' : 'open' };
  }) };
}

// Deliberately not a general skill parser. Only the fixture's explicit obligation markers carry semantics.
function skillRecords(text) {
  const lines = text.trimEnd().split('\n');
  if (!/^# [^\r\n]+$/.test(lines[0])) throw new Error('Invalid skill heading');
  const entries = new Map();
  for (const line of lines.slice(1)) {
    if (!line) continue;
    const match = /^(STOP|OUTPUT|REF) \[([a-z0-9-]+)\]: (\S.*)$/.exec(line);
    if (!match || entries.has(match[2])) throw new Error('Invalid or duplicate skill record');
    entries.set(match[2], { kind: match[1], value: match[3] });
  }
  return entries;
}

export function checkSkillChange(before, candidate, oldFiles, newFiles, reviewedMoves = []) {
  const old = skillRecords(before);
  let revised;
  try { revised = skillRecords(candidate); }
  catch { return { formatting: 'fail', status: 'blocked', entries: [] }; }
  const entries = [...old].map(([id, prior]) => {
    const current = revised.get(id);
    let status = 'blocked';
    let reason = `missing-or-changed-${prior.kind.toLowerCase()}`;
    if (prior.kind !== 'REF' && current?.kind === prior.kind && current.value === prior.value) {
      status = 'accepted';
      reason = 'preserved';
    } else if (prior.kind === 'REF' && current?.kind === 'REF' && Object.hasOwn(oldFiles, prior.value) && Object.hasOwn(newFiles, current.value)) {
      const contentSha256 = digest(oldFiles[prior.value]);
      const sameContent = digest(newFiles[current.value]) === contentSha256;
      const matchingMoves = reviewedMoves.filter(move => move.id === id && move.beforeSha256 === digest(before) &&
        move.candidateSha256 === digest(candidate) && move.from === prior.value && move.to === current.value);
      if (sameContent && current.value === prior.value) {
        status = 'accepted';
        reason = 'preserved';
      } else if (sameContent && matchingMoves.length === 1 && matchingMoves[0].contentSha256 === contentSha256) {
        status = 'accepted';
        reason = 'reviewed-relocation';
      } else {
        reason = 'unverified-reference';
      }
    }
    return { id, status, reason };
  });
  return { formatting: 'pass', status: entries.some(row => row.status === 'blocked') ? 'blocked' : 'accepted', entries };
}
