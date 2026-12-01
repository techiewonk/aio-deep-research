import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const fixture = new URL('../assets/timed-beamer-backup-evidence.md', import.meta.url);
const sha256 = text => createHash('sha256').update(text).digest('hex');
const locator = /^Section [1-9]\d?\.[1-9]\d? \/ Table [1-9]\d? \/ row [A-Z]$/;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function exactKeys(value, keys, where) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)),
  `${where}: unexpected or missing fields (external assets are not supported)`);
}

function plain(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max &&
    value === value.trim() && !/[^ -~]/.test(value);
}

export function readExample() {
  const text = readFileSync(fixture, 'utf8').replace(/\r\n/g, '\n');
  const blocks = [...text.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  requireThat(blocks.length === 2, 'Expected a frozen thesis and an editable frame plan');
  const thesisText = blocks[0][1];
  return { thesisText, plan: JSON.parse(blocks[1][1]), planSha256: sha256(blocks[1][1]) };
}

function clock(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

const escapes = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&',
  '#': '\\#', '%': '\\%', '_': '\\_', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}' };
const tex = value => value.replace(/[\\{}$&#%_^~]/g, ch => escapes[ch]);

export function buildExample(thesisText, plan) {
  requireThat(typeof thesisText === 'string' && thesisText.length <= 4096, 'Invalid thesis excerpt size');
  exactKeys(plan, ['thesisSha256', 'frames'], 'Plan');
  requireThat(plan.thesisSha256 === sha256(thesisText), 'Frozen thesis SHA-256 does not match');
  const thesis = JSON.parse(thesisText);
  exactKeys(thesis, ['revision', 'rows'], 'Thesis');
  requireThat(plain(thesis.revision, 60) && /^[a-z0-9-]+$/.test(thesis.revision) &&
    Array.isArray(thesis.rows) && thesis.rows.length >= 1 && thesis.rows.length <= 12,
    'Expected a thesis revision and up to 12 evidence rows');
  const rows = new Map();
  for (const row of thesis.rows) {
    exactKeys(row, ['anchor', 'finding'], 'Evidence row');
    requireThat(typeof row.anchor === 'string' && locator.test(row.anchor) && row.anchor.trim() === row.anchor &&
      plain(row.finding, 200) && !rows.has(row.anchor), 'Invalid or duplicate exact evidence locator');
    rows.set(row.anchor, row.finding);
  }

  requireThat(Array.isArray(plan.frames) && plan.frames.length >= 2 && plan.frames.length <= 12,
    'Expected between 2 and 12 frames');
  let main = 0, backup = 0, elapsed = 0, results = 0;
  const schedule = plan.frames.map(frame => {
    const result = frame?.kind === 'result';
    exactKeys(frame, ['id', 'track', 'kind', 'seconds', 'title', 'cue', result ? 'anchor' : 'body'], 'Frame');
    requireThat((result || frame.kind === 'orientation') && plain(frame.title, 64) && plain(frame.cue, 160),
      'Invalid frame kind, title or speaker cue');
    const start = elapsed;
    if (frame.track === 'main') {
      requireThat(!backup && frame.id === `M${++main}`, 'Main frames must be consecutive and precede backups');
      requireThat(Number.isInteger(frame.seconds) && frame.seconds > 0 && frame.seconds <= 420,
        `${frame.id}: main frame requires positive integer seconds`);
      elapsed += frame.seconds;
      if (result) results++;
    } else {
      requireThat(frame.track === 'backup' && frame.id === `B${++backup}`, 'Invalid backup frame ID or track');
      requireThat(frame.seconds === null, `${frame.id}: backups are excluded from the main clock (seconds must be null)`);
    }
    const anchor = result ? frame.anchor : null;
    if (result) requireThat(rows.has(anchor), `${frame.id}: result requires an exact frozen thesis locator`);
    const body = result ? rows.get(anchor) : frame.body;
    requireThat(plain(body, 200), `${frame.id}: invalid frame body`);
    return { ...frame, anchor, body, window: frame.track === 'main' ? [clock(start), clock(elapsed)] : null };
  });
  requireThat(elapsed === 420, `Main route must total 420 seconds; got ${elapsed}`);
  requireThat(results > 0 && backup > 0, 'Expected a main result and at least one backup');

  const source = [
    String.raw`\documentclass[aspectratio=169]{beamer}`,
    String.raw`\setbeamertemplate{navigation symbols}{}`,
    `% Frozen synthetic thesis ${thesis.revision} SHA-256 ${plan.thesisSha256}`,
    String.raw`\begin{document}`,
    ...schedule.flatMap((frame, i) => [
      ...(i === main ? [String.raw`\appendix`] : []),
      `\\begin{frame}${frame.window ? '' : '[noframenumbering]'}{${frame.id}: ${tex(frame.title)}}`,
      frame.window ? `\\framesubtitle{Main clock: ${frame.window.join(' to ')}}` : String.raw`\framesubtitle{Backup: Q\&A only}`,
      tex(frame.body),
      ...(frame.anchor === null ? [] : [`\\par\\medskip\\small Evidence: ${tex(frame.anchor)}`]),
      `\\note{${tex(frame.cue)}}`,
      String.raw`\end{frame}`,
    ]),
    String.raw`\end{document}`,
    '',
  ].join('\n');
  return { mainSeconds: elapsed, mainFrames: main, backupFrames: backup, schedule, source };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireThat(process.argv.length === 2, 'This checker only emits the bundled example');
    const { thesisText, plan } = readExample();
    process.stdout.write(buildExample(thesisText, plan).source);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
