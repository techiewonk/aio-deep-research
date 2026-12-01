import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sourcePath = new URL('../assets/evidence-linked-abstract-replay.md', import.meta.url);
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const zhWords = new Intl.Segmenter('zh', { granularity: 'word' });
const wordCount = (text, language) => language === 'zh'
  ? [...zhWords.segment(text)].filter(segment => segment.isWordLike).length
  : (text.match(/\S+/gu) ?? []).length;

export const profiles = {
  paper: { language: 'en', cap: 250, sections: [
    ['Background', 'background'], ['Methods', 'method'], ['Results', 'result'],
    ['Limitations', 'limitation'], ['Conclusions', 'conclusion'],
  ] },
  callA: { language: 'en', cap: 180, sections: [
    ['Objective', 'background'], ['Methods', 'method'], ['Results', 'result'],
    ['Conclusion', 'limitation', 'conclusion'],
  ] },
  callB: { language: 'en', cap: 120, sections: [
    ['Purpose', 'background'], ['Design', 'method'], ['Findings', 'result'],
    ['Scope and implications', 'limitation', 'conclusion'],
  ] },
  chinese: { language: 'zh', cap: 200, sections: [
    ['背景', 'background'], ['方法', 'method'], ['结果', 'result'], ['结论', 'limitation', 'conclusion'],
  ] },
};

export function readFixture() {
  const text = readFileSync(sourcePath, 'utf8');
  const [, json] = /^```json\r?\n([\s\S]*?)\r?\n```$/m.exec(text) ?? [];
  if (!json) throw new Error('Missing fixed source record.');
  return JSON.parse(json);
}

const eligible = (row, language, roles) => roles.includes(row.role) && typeof row[language] === 'string';

export function audit(source, profile, draft) {
  const { language, cap, sections } = profile;
  const headings = draft.map(section => section.heading);
  const expectedHeadings = sections.map(([heading]) => heading);
  const headingsPass = headings.length === expectedHeadings.length && headings.every((heading, i) => heading === expectedHeadings[i]);
  const body = draft.flatMap(section => section.excerpts.map(row => row.text)).join('\n');
  const words = wordCount(body, language);
  const lengthPass = words <= cap;
  const sourceSha256 = sha(JSON.stringify(source));
  const findings = [];
  if (!headingsPass) findings.push({ code: 'headings-mismatch' });
  if (!lengthPass) findings.push({ code: 'over-cap' });
  const links = [];
  const used = new Set();
  const sourceRows = new Map(source.passages.map(row => [row.locator, row]));
  for (const [i, section] of draft.entries()) {
    const roles = sections[i]?.slice(1) ?? [];
    for (const { locator, text } of section.excerpts) {
      const original = sourceRows.get(locator);
      if (!original || !eligible(original, language, roles) || used.has(locator)) {
        findings.push({ code: 'invalid-locator', locator });
      } else if (text !== original[language]) {
        findings.push({ code: 'source-text-mismatch', locator });
      } else {
        used.add(locator);
        links.push({ heading: section.heading, locator, passageSha256: sha(text) });
      }
    }
  }
  for (const [heading, ...roles] of sections) {
    for (const row of source.passages.filter(row => row.required && eligible(row, language, roles))) {
      if (!used.has(row.locator)) findings.push({ code: 'unverified-required-passage', heading, locator: row.locator });
    }
  }
  if (!used.has(source.resultLocator) && !findings.some(row => row.code === 'unverified-required-passage' && row.locator === source.resultLocator)) {
    findings.push({ code: 'unverified-primary-result', locator: source.resultLocator });
  }
  return { pass: findings.length === 0, sourceSha256, expectedHeadings, headings, headingsPass, cap, words, lengthPass, links, findings };
}

export function extract(source, profile, { expanded = false } = {}) {
  return profile.sections.map(([heading, ...roles]) => ({ heading, excerpts: source.passages
    .filter(row => (expanded || row.required) && eligible(row, profile.language, roles))
    .map(row => ({ locator: row.locator, text: row[profile.language] })) }));
}

export function shorten(source, profile, expanded) {
  const draft = structuredClone(expanded);
  const protectedLocators = new Set(source.passages.filter(row => row.required).map(row => row.locator));
  protectedLocators.add(source.resultLocator);
  for (const section of draft.slice().reverse()) {
    for (let i = section.excerpts.length - 1; i >= 0; i--) {
      if (audit(source, profile, draft).lengthPass) return draft;
      if (!protectedLocators.has(section.excerpts[i].locator)) section.excerpts.splice(i, 1);
    }
  }
  return draft; // If required material alone is too long, audit still blocks it.
}

const render = draft => draft.map(({ heading, excerpts }) => `${heading}\n${excerpts.map(row => row.text).join(' ')}`).join('\n\n');

// The v0.2.0 entry re-exports this module; run only when either path is invoked directly.
const invoked = process.argv[1] && pathToFileURL(process.argv[1]).href;
if (invoked === import.meta.url || invoked === new URL('./check-evidence-linked-abstract-replay.mjs', import.meta.url).href) {
  if (process.argv.length !== 3 || process.argv[2] !== '--replay') {
    console.error('Use --replay to run the bundled fictional abstract review.');
    process.exitCode = 2;
  } else {
    const source = readFixture();
    const report = Object.fromEntries(Object.entries(profiles).map(([name, profile]) => {
      const call = name === 'callA' || name === 'callB';
      const initial = extract(source, profile, { expanded: call });
      const draft = call ? shorten(source, profile, initial) : initial;
      const review = audit(source, profile, draft);
      if (!review.pass) process.exitCode = 1;
      return [name, { abstract: render(draft), initialWords: audit(source, profile, initial).words, ...review }];
    }));
    console.log(JSON.stringify(report, null, 2));
  }
}
