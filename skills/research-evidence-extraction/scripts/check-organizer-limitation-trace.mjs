import { createHash } from 'node:crypto';

const keysExactly = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const boundedList = (value, max) => Array.isArray(value) && value.length > 0 && value.length <= max;
const matches = (value, pattern) => typeof value === 'string' && value.length <= 64 && value === value.trim() && pattern.test(value);
const isId = value => matches(value, /^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
const isFeature = value => matches(value, /^[a-z]+(?:[ -][a-z]+)*$/u);

async function readFixture(pin) {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 8192) throw new Error('Organizer fixture exceeds 8 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, length);
  if (createHash('sha256').update(bytes).digest('hex') !== pin) {
    throw new Error('Organizer fixture SHA-256 mismatch.');
  }
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const fixture = JSON.parse(text);
  // Require the documented form so duplicate JSON members cannot silently change a locator.
  if (`${JSON.stringify(fixture, null, 2)}\n` !== text) throw new Error('Expected canonical organizer JSON with final LF.');
  return fixture;
}

function trace(fixture, sha256) {
  if (!keysExactly(fixture, ['schemaVersion', 'disclosureId', 'embodiments', 'review']) || fixture.schemaVersion !== 1 ||
      !isId(fixture.disclosureId) || !fixture.disclosureId.startsWith('toy-') ||
      !boundedList(fixture.embodiments, 4) || !boundedList(fixture.review, 16) ||
      !fixture.review.every(isFeature) || new Set(fixture.review).size !== fixture.review.length) {
    throw new Error('Invalid synthetic organizer fixture.');
  }
  const ids = new Set();
  const figures = new Set();
  const byNumeral = new Map();
  const inspectedLocators = [];
  const mentions = fixture.embodiments.flatMap((embodiment, i) => {
    if (!keysExactly(embodiment, ['id', 'figure', 'callouts']) || !isId(embodiment.id) ||
        !matches(embodiment.figure, /^FIG\. [1-9][0-9]{0,2}$/u) || !boundedList(embodiment.callouts, 16) ||
        ids.has(embodiment.id) || figures.has(embodiment.figure)) {
      throw new Error('Invalid or duplicate embodiment or figure.');
    }
    ids.add(embodiment.id);
    figures.add(embodiment.figure);
    const scope = `/embodiments/${i}/callouts`;
    inspectedLocators.push(scope);
    const seen = new Set();
    return embodiment.callouts.map((callout, j) => {
      const { numeral, feature } = callout ?? {};
      if (!keysExactly(callout, ['numeral', 'feature']) || !Number.isInteger(numeral) || numeral < 1 || numeral > 999 ||
          !isFeature(feature) || seen.has(numeral)) throw new Error('Invalid or duplicate drawing callout.');
      seen.add(numeral);
      const mention = { numeral, feature, embodiment: embodiment.id, figure: embodiment.figure, locator: `${scope}/${j}` };
      if (!byNumeral.has(numeral)) byNumeral.set(numeral, []);
      byNumeral.get(numeral).push(mention);
      return mention;
    });
  });

  const numeralConflicts = [...byNumeral]
    .filter(([, rows]) => new Set(rows.map(row => row.feature)).size > 1)
    .map(([numeral, rows]) => ({ numeral, status: 'unresolved', resolutionOwner: 'disclosure-owner', mentions: rows }));
  const featureTrace = fixture.review.map((feature, i) => {
    const disclosureLocators = mentions.filter(row => row.feature === feature).map(row => row.locator);
    const row = { feature, reviewLocator: `/review/${i}`, disclosureLocators };
    return disclosureLocators.length ? { ...row, status: 'literal-mention' } : {
      ...row, status: 'unresolved', reason: 'no-exact-label-in-pinned-legends', inspectedLocators, resolutionOwner: 'disclosure-owner',
    };
  });
  return { schemaVersion: 1, disclosureId: fixture.disclosureId, sha256, mentions, numeralConflicts, featureTrace };
}

try {
  const [pin, ...extra] = process.argv.slice(2);
  if (extra.length || pin?.length !== 64 || !/^[a-f0-9]+$/u.test(pin)) {
    throw new Error('Usage: node check-organizer-limitation-trace.mjs FIXTURE_SHA256 < organizer.json');
  }
  const fixture = await readFixture(pin);
  process.stdout.write(`${JSON.stringify(trace(fixture, pin), null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
