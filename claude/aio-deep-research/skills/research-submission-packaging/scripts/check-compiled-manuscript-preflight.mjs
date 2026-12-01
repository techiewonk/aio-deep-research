import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const keyPattern = /^[A-Za-z][A-Za-z0-9:_-]*$/;
const roots = ['main.tex', 'review.qmd'];
const bibliography = ['notes.bib', 'extra.bib'];
// Original, literal, fictional fixture only. No compiler, shell, or user file is read.
export const fixture = Object.freeze({
  'main.tex': String.raw`\input{left.tex}
\input{right.tex}
\input{metadata.tex}
\input{table.tex}
% \input{stale.tex}
The reported index is 0.125.
`,
  'left.tex': '\\input{shared.tex}\n',
  'right.tex': '\\input{shared.tex}\n',
  'shared.tex': String.raw`Compare \cite{amber, lostnote}.
% Ignore \cite{commentonly}.
`,
  'stale.tex': String.raw`Appendix \cite{staleonly}, see \ref{absent-appendix-label}.
`,
  'metadata.tex': String.raw`Compare \cite{amber,slate,wick,atlas}.
`,
  'table.tex': String.raw`\begin{tabular}{lr}
Index & 0.152 \\
\end{tabular}
`,
  'review.qmd': '{{< include notes.qmd >}}\n',
  'notes.qmd': 'Compare [@wick].\nCheck [@ambers].\nMalformed [@bad!key].\n<!-- Ignore [@hidden]. -->\n',
  'notes.bib': '@misc{amber, title={Amber Index}}\n@misc{slate, title={Slate Index}}\n@misc{wick, title={Wick Index}}\n@misc{atlas, title={Atlas Index}}\n@misc{orphan, title={Orphan Index}}\n',
  'extra.bib': '@misc{slate, title={Slate Index}}\n',
  'audit.json': '[\n{"key":"amber","title":"Amber Index","year":2001},\n{"key":"slate","title":"Slate List","year":2002},\n{"key":"wick","title":"Wick Index"}\n]\n',
  'independent.json': '[\n{"key":"amber","title":"Amber Index","year":2001},\n{"key":"slate","title":"Slate Index","year":2002},\n{"key":"wick","title":"Wick Index","year":2003},\n{"key":"atlas","title":"Atlas Index","year":2004}\n]\n',
  'design.txt': 'adjustment=site\n',
  'model.R': 'model <- lm(index ~ treatment, data = toy)\n',
});

const lines = (files, name) => files[name].split('\n').entries();
const locate = (file, line, column) => ({ file, line: line + 1, column: column + 1 });
const parseRows = (files, file) => Array.from(lines(files, file)).filter(([, text]) => text.startsWith('{'))
  .map(([i, text]) => ({ ...JSON.parse(text.replace(/,$/, '')), at: locate(file, i, 0) }));

function oneEdit(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) return [...a].filter((char, i) => char !== b[i]).length === 1;
  if (a.length < b.length) [a, b] = [b, a];
  return [...a].some((_, i) => a.slice(0, i) + a.slice(i + 1) === b);
}

export function replay() {
  const files = fixture;
  const active = new Set();
  const uses = new Map();
  const entries = new Map();
  const exclusions = [];
  function scan(file, path = []) {
    if (path.includes(file) || !Object.hasOwn(files, file)) throw new Error('Invalid literal include graph');
    const route = [...path, file];
    const firstVisit = !active.has(file);
    active.add(file);
    const tex = file.endsWith('.tex');
    for (const [i, raw] of lines(files, file)) {
      const comment = raw.indexOf(tex ? '%' : '<!--');
      if (comment !== -1 && firstVisit) exclusions.push(locate(file, i, comment));
      const text = comment < 0 ? raw : raw.slice(0, comment);
      const include = (tex ? /^\\input\{([a-z]+\.tex)\}$/ : /^\{\{< include ([a-z]+\.qmd) >\}\}$/).exec(text);
      if (include) scan(include[1], route);
      const citations = tex ? /(?<=\\cite\{)[^{}]+(?=\})/g : /(?<=\[@)[^\]]+(?=\])/g;
      for (const match of text.matchAll(citations)) {
        let offset = match.index;
        for (const part of tex ? match[0].split(',') : [match[0]]) {
          const key = part.trim();
          const at = locate(file, i, offset + part.length - part.trimStart().length);
          offset += part.length + 1;
          const identity = JSON.stringify([key, at]);
          if (!uses.has(identity)) uses.set(identity, { key, at, routes: [] });
          uses.get(identity).routes.push(route);
        }
      }
    }
  }
  roots.forEach(root => scan(root));
  for (const file of bibliography) {
    for (const [i, text] of lines(files, file)) {
      const match = /(?<=^@misc\{)[^,]+(?=,)/.exec(text);
      if (!match) continue;
      if (!entries.has(match[0])) entries.set(match[0], []);
      entries.get(match[0]).push(locate(file, i, match.index));
    }
  }
  const findings = [];
  const census = new Map();
  for (const { key, at, routes } of uses.values()) {
    if (!census.has(key)) census.set(key, []);
    census.get(key).push({ at, routes });
  }
  for (const [key, occurrences] of census) {
    if (!keyPattern.test(key)) findings.push({ kind: 'malformed', key, occurrences });
    else if (!entries.has(key)) {
      const suggestions = [...entries].filter(([other]) => oneEdit(key, other)).map(([key, at]) => ({ key, at }));
      findings.push({ kind: 'missing', key, occurrences });
      if (suggestions.length) findings.push({ kind: 'near-match', key, occurrences, suggestions });
    }
  }
  for (const [key, at] of entries) {
    if (!census.has(key)) findings.push({ kind: 'unused', key, at });
    if (at.length > 1) findings.push({ kind: 'duplicate-bibliography-key', key, at });
  }

  // Compare independent fictional records only within the explicit four-key audit scope.
  const scope = [...uses.values()].filter(({ at }) => at.file === 'metadata.tex');
  const audit = new Map(parseRows(files, 'audit.json').map(row => [row.key, row]));
  const independent = new Map(parseRows(files, 'independent.json').map(row => [row.key, row]));
  const metadataFindings = [];
  for (const { key, at } of scope) {
    const recorded = audit.get(key);
    const expected = independent.get(key);
    if (!recorded) metadataFindings.push({ kind: 'absent-audit-key', key, at, independentAt: expected.at });
    else for (const field of ['title', 'year']) {
      const refs = { key, field, at: recorded.at, independentAt: expected.at };
      if (!Object.hasOwn(recorded, field)) metadataFindings.push({ kind: 'missing-field', ...refs });
      else if (recorded[field] !== expected[field]) metadataFindings.push({ kind: 'metadata-mismatch', ...refs,
        recorded: recorded[field], independent: expected[field] });
    }
  }
  const cell = (file, pattern) => {
    for (const [i, text] of lines(files, file)) {
      const match = pattern.exec(text);
      if (match) return { value: match[0], at: locate(file, i, match.index) };
    }
    throw new Error('Missing declared fixture cell');
  };
  const prose = cell('main.tex', /(?<=reported index is )\d+\.\d+/);
  const table = cell('table.tex', /(?<=^Index & )\d+\.\d+/);
  const design = cell('design.txt', /(?<=^adjustment=)\w+/);
  const code = cell('model.R', /(?<= ~ )[a-z]+(?: \+ [a-z]+)*(?=,)/);
  const missingAdjustment = !code.value.split(' + ').includes(design.value);
  const citedKeys = [...census.keys()].filter(key => keyPattern.test(key)).length;
  const texBuildDefects = findings.filter(({ kind }) => kind === 'missing').flatMap(({ kind, key, occurrences }) => {
    const texUses = occurrences.filter(({ at }) => at.file.endsWith('.tex'));
    return texUses.length ? [{ kind, key, occurrences: texUses }] : [];
  });
  return {
    files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, sha(text)])),
    roots: [...roots], active: [...active], inactive: Object.keys(files).filter(name => /\.(tex|qmd)$/.test(name) && !active.has(name)), exclusions,
    counts: { citedKeys, malformedKeys: census.size - citedKeys, distinctSites: uses.size,
      pathOccurrences: [...uses.values()].reduce((n, { routes }) => n + routes.length, 0) },
    exact: [...census.keys()].filter(key => entries.has(key)).map(key => ({ key,
      status: entries.get(key).length === 1 ? 'unique' : 'ambiguous', occurrences: census.get(key), at: entries.get(key) })),
    findings, texBuildDefects,
    metadata: { status: metadataFindings.length ? 'blocked' : 'checked', scope, findings: metadataFindings },
    valueReview: prose.value === table.value ? [] : [{ kind: 'exact-value-mismatch', prose, table }],
    designReview: missingAdjustment ? [{ kind: 'identification-code-mismatch', design, code }] : [],
    mayChangeResults: false,
    limits: 'Fixed literal fixture only; not a general TeX, Quarto or BibTeX parser. No build, external metadata verification, claim support, novelty, venue judgment or release decision.',
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(replay(), null, 2));
}
