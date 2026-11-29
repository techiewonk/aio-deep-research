import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const image = markup => `data:image/svg+xml,${encodeURIComponent(markup)}`;
const ornament = image('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><path d="M6 0L12 6L6 12L0 6Z"/></svg>');
const plot = image('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 80"><path d="M25 10V60H130" fill="none" stroke="#000"/><path d="M40 50L115 20" fill="none" stroke="#000" stroke-width="2"/><g font-size="10"><text x="9" y="53">2</text><text x="9" y="23">8</text><text x="30" y="74">Dawn</text><text x="104" y="74">Dusk</text></g></svg>');
const plotAlternative = 'Counts rise from 2 at dawn to 8 at dusk.';
function supplement(level, label, alternative, ink) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Marsh count supplement</title></head>
<body>
<h1 id="title">Marsh count supplement</h1>
<h${level} id="results">Counts by time of day</h${level}>
<button id="switch-view" type="button">${label}</button>
<img id="ornament" src="${ornament}" alt="">
<figure>
<img id="counts-plot" src="${plot}" alt="${alternative}">
<figcaption>Observed counts at two times of day</figcaption>
</figure>
<p id="sampling-note" style="font-size: 16px; font-weight: 400; color: ${ink}; background-color: #ffffff;">Both visits used the same route.</p>
</body>
</html>
`;
}

const fixtures = Object.freeze({
  baseline: supplement(3, 'Switch view', 'Plot', '#aaaaaa'),
  revision: supplement(2, '', 'Plot', '#aaaaaa'),
  structure: supplement(3, 'Switch view', 'Plot', '#595959'),
  corrected: supplement(2, 'Switch view', plotAlternative, '#595959'),
  unsupported: supplement(2, '', 'Plot', 'currentColor'),
});
const pins = Object.freeze({
  baseline: 'aae20370eff40a5b0755f3c8f771290ef4631c7a588eefced03090e8ac11ef75',
  revision: '387d362226e5a1ee2a8b52aa8c603efd3188a045110c957815562997d0f7403e',
  structure: 'bc41a92ed2246746f73f1e2a5ba1c6d45b4340e258d4384b2e08d78bbad37dca',
  corrected: '081d76af33637f74bfa2fb2a529a3f7ba05daf37c00b646a0144ad767d9e6713',
  unsupported: 'ff322a50d8e540430d03017d471a76615af29229cd900a4ccc38733ed3001bb6',
});
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function syntheticHtml(name) {
  if (!Object.hasOwn(fixtures, name)) throw new Error('Unknown built-in fixture.');
  return fixtures[name];
}

function one(html, rule) {
  const matches = [...html.matchAll(rule)];
  if (matches.length !== 1) throw new Error('Expected exactly one match in the fixture grammar.');
  return matches[0];
}

function contrastRatio(foreground, background) {
  function luminance(hex) {
    const linear = hex.slice(1).match(/../g).map(channel => {
      const value = Number.parseInt(channel, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

// Source observations for these exact static exports only. Nothing is rendered or executed.
export function observeSyntheticHtml(name, html = syntheticHtml(name)) {
  if (!Object.hasOwn(pins, name) || typeof html !== 'string' || html.length > 4096 ||
      Buffer.byteLength(html, 'utf8') > 4096 || sha256(html) !== pins[name]) {
    throw new Error('Expected bounded UTF-8 HTML matching the built-in revision pin.');
  }
  const results = [];
  function observe(id, criterion, locator, severity, inspect) {
    let observation;
    try { observation = inspect(); }
    catch (error) { observation = { result: 'scan-failed', note: error.message }; }
    results.push({ id, method: 'automated', criterion, locator, ...observation,
      severity: observation.result === 'fail' ? severity : null });
  }
  const outcome = (defect, note) => ({ result: defect ? 'fail' : 'pass', note });
  observe('control-name', '4.1.2', '#switch-view', 'high', () => {
    const [, label] = one(html, /^<button id="switch-view" type="button">([^<]*)<\/button>$/gm);
    return outcome(!label.trim(), label.trim() ? 'Native button has a text label.' :
      'Native button has no text or naming attributes in this fixture.');
  });
  observe('heading-order', '1.3.1 (semantic structure heuristic)', '#results', 'medium', () => {
    const headings = [...html.matchAll(/^<h([1-6]) id="([a-z-]+)">[^<]+<\/h\1>$/gm)];
    if (headings.length !== 2 || headings[0][2] !== 'title' || headings[1][2] !== 'results') {
      throw new Error('Expected the two fixture headings in order.');
    }
    const [first, next] = headings.map(match => Number(match[1]));
    return outcome(next > first + 1, `Native heading sequence: h${first} → h${next}.`);
  });
  function alt(locator) {
    const images = [...html.matchAll(/^<img id="([a-z-]+)" src="data:image\/svg\+xml,[^"]+" alt="([^"]*)">$/gm)];
    if (images.length !== 2 || images[0][1] !== 'ornament' || images[1][1] !== 'counts-plot') {
      throw new Error('Expected the two fixture images in order.');
    }
    return images.find(match => `#${match[1]}` === locator)[2];
  }
  observe('decorative-alt', '1.1.1', '#ornament', 'low', () =>
    outcome(alt('#ornament') !== '', 'The fixture declares this ornament decorative; its alt should be empty.'));
  observe('plot-alt', '1.1.1', '#counts-plot', 'medium', () => {
    const alternative = alt('#counts-plot');
    const defect = alternative !== plotAlternative;
    return outcome(defect, defect ? `Alt “${alternative}” and the caption omit the fixture's result (2 at dawn, 8 at dusk).` :
      'Alt includes the fixture’s expected result.');
  });
  observe('text-contrast', '1.4.3', '#sampling-note', 'medium', () => {
    const [, foreground, background] = one(html, /^<p id="sampling-note" style="font-size: 16px; font-weight: 400; color: ([^;]+); background-color: ([^;]+);">[^<]+<\/p>$/gm);
    if (![foreground, background].every(color => /^#[a-f\d]{6}$/.test(color))) {
      throw new Error('Cannot measure this declaration: expected two explicit opaque sRGB hex colors.');
    }
    const ratio = contrastRatio(foreground, background);
    const minimum = 4.5;
    return { ...outcome(ratio < minimum, 'Measured from the declared opaque sRGB colors for the normal text sample.'),
      measurement: { foreground, background, ratio, minimum } };
  });
  for (const [id, locator] of [['keyboard', '#switch-view'], ['screen-reader', 'document']]) {
    results.push({ id, method: 'manual', criterion: id === 'keyboard' ? '2.1.1' : 'Screen-reader use', locator,
      result: 'not-run', note: 'Not tested; the source scanner does not exercise assisted use.', severity: null });
  }
  const count = result => results.filter(row => row.result === result).length;
  return { fixture: name, artifactSha256: pins[name], scope: 'Pinned synthetic HTML source only; no conformance or release determination.',
    status: count('scan-failed') ? 'scan-failed' : count('fail') ? 'findings-observed' : 'no-findings-in-scoped-checks',
    coverage: { tested: count('pass') + count('fail'), pass: count('pass'), fail: count('fail'),
      'not-run': count('not-run'), 'scan-failed': count('scan-failed') }, results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error(`Run with exactly one built-in fixture: ${Object.keys(fixtures).join(', ')}.`);
    const report = observeSyntheticHtml(process.argv[2]);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === 'scan-failed' ? 2 : report.status === 'findings-observed' ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
