import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// First-party component model, not HTML, computed CSS, or a browser observation.
const fixtures = Object.freeze({
  original: '{"rows":["Creek A"],"emptyText":null,"caution":{"text":"Estimates have high uncertainty.","hideAtOrBelow":480},"recovery":{"narrow":"button","wide":"button"}}\n',
  retest: '{"rows":["Creek A"],"emptyText":"No matching readings. Clear the filter to show all readings.","caution":{"text":"Estimates have high uncertainty.","hideAtOrBelow":480},"recovery":{"narrow":"pointer-only","wide":"button"}}\n',
});
const pins = Object.freeze({
  original: 'f0c42f9a0d9f9e52e9eea332e837742f8b139322d53a8bf8d57f66fb2121b09e',
  retest: 'f858c31617a32474a0fe5423620bd3367b8151e70d46fc80375f7fdadd6ba72f',
});

const cautionText = 'Estimates have high uncertainty.';
const emptyText = 'No matching readings. Clear the filter to show all readings.';
const widths = Object.freeze({ narrow: 390, wide: 1024 });
const unmatched = 'no-such-creek';
const locators = Object.freeze({
  filter: '#filter', chart: '#chart-data > summary', clear: '#clear-filter', next: '#after-results',
  empty: '#empty-status', caution: '#uncertainty-note',
});

export function fixtureBytes(name) {
  if (!Object.hasOwn(fixtures, name)) throw new Error('Expected a known synthetic build: original or retest');
  return fixtures[name];
}

export function replay(name, bytes = fixtureBytes(name)) {
  fixtureBytes(name); // Reject unknown names even if bytes were supplied.
  const fixtureSha256 = createHash('sha256').update(bytes).digest('hex');
  if (fixtureSha256 !== pins[name]) throw new Error(`Synthetic fixture digest mismatch: ${name}`);
  const fixture = JSON.parse(bytes);
  return {
    build: name, fixtureSha256, evidence: 'synthetic-component-model', browser: 'not-run',
    wide: probe(fixture, 'wide'), narrow: probe(fixture, 'narrow'),
  };
}

function probe(fixture, size) {
  const width = widths[size];
  const rowsFor = query => fixture.rows.filter(row => row.toLowerCase().includes(query));
  const rows = rowsFor(unmatched);
  const tabOrder = [locators.filter, locators.chart];
  if (fixture.recovery[size] === 'button') tabOrder.push(locators.clear);
  tabOrder.push(locators.next);

  // Replay steps against the modeled control order and state. Do not credit them as UI input.
  let index = 0;
  let chartOpen = false;
  let filter = unmatched;
  const press = key => {
    if (key === 'Tab') index = (index + 1) % tabOrder.length;
    const focus = tabOrder[index];
    if (key === 'Enter' && focus === locators.chart) chartOpen = !chartOpen;
    if (key === 'Enter' && focus === locators.clear) filter = '';
    return { key, focus, chartOpen, filter };
  };
  const chart = ['Tab', 'Enter', 'Enter'].map(press);
  const recovery = ['Tab', 'Enter'].map(press);
  const caution = width <= fixture.caution.hideAtOrBelow ? null : fixture.caution.text;
  const explanation = rows.length === 0 ? fixture.emptyText : null;
  return {
    width, initialFocus: locators.filter, filterInput: unmatched, initialRows: rowsFor(''), filteredRows: rows,
    explanation: { locator: locators.empty, text: explanation, status: rows.length === 0 && explanation === emptyText ? 'pass' : 'fail' },
    caution: { locator: locators.caution, declaredText: fixture.caution.text, shownText: caution, status: caution === cautionText ? 'pass' : 'fail' },
    chart: {
      locator: locators.chart, steps: chart,
      status: chart.every(step => step.focus === locators.chart) &&
        !chart[0].chartOpen && chart[1].chartOpen && !chart[2].chartOpen ? 'pass' : 'fail',
    },
    recovery: {
      locator: locators.clear, steps: recovery, rowsAfterEnter: rowsFor(filter),
      status: recovery[0].focus === locators.clear && filter === '' ? 'pass' : 'fail',
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected exactly one synthetic build: original or retest');
    process.stdout.write(`${JSON.stringify(replay(process.argv[2]), null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
