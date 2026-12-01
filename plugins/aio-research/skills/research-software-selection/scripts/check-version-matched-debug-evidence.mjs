const pinKeys = ['tool', 'version', 'revision', 'platform'];
const token = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const version = value => typeof value === 'string' && /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/.test(value);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
// Locators name lines in supplied records. They are not opened or resolved as paths.
const locator = value => typeof value === 'string' && /^[a-z0-9-]+\.log#L[1-9][0-9]*$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;

function validPin(pin) {
  return token(pin?.tool) && version(pin.version) && revision(pin.revision) && token(pin.platform);
}

function mismatches(pin, target) {
  return pinKeys.filter(key => pin?.[key] !== target[key]);
}

/** Compare supplied offline records. A passing receipt covers only its named note and fixture. */
export function checkVersionMatchedDebugEvidence({ target, notes, fixture, receipt }) {
  if (!validPin(target) || !token(fixture?.id) || !text(fixture.input) || !text(fixture.expected) || !Array.isArray(notes)) {
    throw new TypeError('Provide an exact target pin, a known-answer fixture, and an array of notes.');
  }
  const seen = new Set();
  return notes.map(note => {
    if (!validPin(note?.pin) || !locator(note.locator) || seen.has(note.locator) ||
        !['official', 'community'].includes(note.authority) || !text(note.excerpt)) {
      throw new TypeError('Each note needs an exact pin, authority, excerpt, and unique offline locator.');
    }
    seen.add(note.locator);
    const different = mismatches(note.pin, target);
    const row = {
      authority: note.authority,
      sourcePin: Object.fromEntries(pinKeys.map(key => [key, note.pin[key]])),
      noteLocator: note.locator,
      excerpt: note.excerpt,
      relevance: different.length ? 'mismatched' : 'exact',
      mismatchedFields: different,
      decision: different.length ? 'reject' : 'retain',
      compatibility: 'unverified',
      proof: null,
    };
    if (!different.length && receipt?.noteLocator === note.locator && validPin(receipt.pin) &&
        !mismatches(receipt.pin, target).length && receipt.fixtureId === fixture.id &&
        receipt.input === fixture.input && receipt.observed === fixture.expected &&
        locator(receipt.locator) && receipt.locator !== note.locator) {
      row.compatibility = 'verified-for-fixture';
      row.proof = {
        fixtureId: fixture.id,
        input: fixture.input,
        expected: fixture.expected,
        observed: receipt.observed,
        locator: receipt.locator,
      };
    }
    return row;
  });
}
