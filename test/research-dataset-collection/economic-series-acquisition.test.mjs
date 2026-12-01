import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareSeries, partitionObservations, recordProviderChoices } from
  '../../skills/research-dataset-collection/scripts/check-economic-series-acquisition.mjs';

const skill = new URL('../../skills/research-dataset-collection/', import.meta.url);
const jsonLines = name => [...readFileSync(new URL(`assets/${name}.md`, skill), 'utf8')
  .matchAll(/^```json\r?\n([^\r\n]+)\r?\n```$/gm)].map(match => match[1]);
const [line] = jsonLines('economic-series-acquisition-replay');
const fixture = JSON.parse(line);

test('historical documented import exposes the same functions', async () => {
  const historical = await import('../../skills/research-dataset-collection/scripts/check-economic-series-acquisition.mjs');
  assert.deepEqual({ ...historical }, { compareSeries, partitionObservations, recordProviderChoices });
});

test('original: same-label nominal and real series are not comparable as recorded', () => {
  assert.equal(createHash('sha256').update(line).digest('hex'),
    '387285135ce03b31224b8d769d12d9548ff2cd274d89f9f762990a3f2f77261d');
  const [nominal, real] = fixture.series;
  assert.equal(nominal.label, real.label);
  assert.deepEqual(compareSeries(nominal, real), {
    series: [nominal, real], mismatches: ['basis', 'adjustment', 'asOf'], status: 'comparison-withheld',
  });
  assert.equal(compareSeries(nominal, { ...nominal }).status, 'compatible-as-recorded');
  for (const key of ['basis', 'adjustment', 'asOf', 'currency']) {
    const changed = key === 'currency' ? 'OTHER-SYN' : real[key];
    const result = compareSeries(nominal, { ...nominal, [key]: changed });
    assert.deepEqual(result.mismatches, [key]);
    assert.equal(result.status, 'comparison-withheld');
  }
});

test('original: entity metadata separates a regional aggregate; suppressed cell remains null', () => {
  const [suppressed, zero, aggregate] = fixture.observations;
  assert.deepEqual(partitionObservations(fixture.observations, fixture.entities), {
    countries: [suppressed, zero], aggregates: [aggregate], countryTotalInputs: [zero],
  });
  assert.equal(suppressed.status, 'suppressed');
  assert.equal(suppressed.value, null);
  assert.equal(zero.value, 0);
  assert.throws(() => partitionObservations([aggregate], fixture.entities.slice(0, 1)), /conflicting entity metadata/);
  assert.throws(() => partitionObservations([{ ...suppressed, value: 0 }], fixture.entities), /Invalid observation/);
});

test('original: unavailable provider and valid quarterly local response are both recorded without resampling', () => {
  const { frequency, primary, fallback } = fixture.request;
  assert.deepEqual(recordProviderChoices(frequency, primary, fallback), {
    requestedFrequency: 'annual',
    choices: [
      { provider: 'SYN-PRIMARY', outcome: 'unavailable' },
      { provider: 'SYN-LOCAL', offeredFrequency: 'quarterly', observations: 1, outcome: 'rejected-frequency-mismatch' },
    ],
    selectedProvider: null, resampling: 'not-performed',
  });
  assert.equal(recordProviderChoices('quarterly', primary, fallback).choices[1].outcome, 'frequency-matches-not-selected');
  assert.throws(() => recordProviderChoices(frequency, primary, { ...fallback, observations: [{ period: '2023', value: 5 }] }),
    /Invalid or duplicate fallback observation/);
});

test('original: a verified first page is incomplete; retained vintage and aggregate do not enter country totals', () => {
  const [page] = jsonLines('held-economic-series-pages');
  const child = spawnSync(process.execPath, [
    fileURLToPath(new URL('scripts/check-held-economic-series-pages.mjs', skill)),
    '07f620bfb914dc5193a87d46d2d2a59f0e9772c085cfae587a3000b3c693be4d',
    '9ec0e58898d6dcb11cf120b2b30372aeec38c54c5b1fa6ab08c1eddde73f86ce',
  ], { input: `${page}\n`, encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * 1024 });
  assert.ifError(child.error);
  assert.equal(child.stderr, '');
  assert.equal(child.status, 1);
  const { pagination, observations } = JSON.parse(child.stdout);
  assert.equal(pagination.status, 'incomplete');
  assert.equal(pagination.expectedPages, 2);
  assert.deepEqual(pagination.pages.map(row => row.status), ['verified', 'missing']);
  const { countries, aggregates, countryTotalInputs } = partitionObservations(observations, fixture.entities);
  assert.equal(countries.length, 2);
  assert.deepEqual(aggregates, [{ entity: 'X-REGION', aggregate: true, period: '2023', asOf: '2024-01-15',
    value: 80, page: 1, locator: '/rows/2/value' }]);
  assert.deepEqual(countryTotalInputs, [{ entity: 'X-ELM', aggregate: false, period: '2021', asOf: '2024-01-15',
    value: 10, page: 1, locator: '/rows/0/value' }]);
});
