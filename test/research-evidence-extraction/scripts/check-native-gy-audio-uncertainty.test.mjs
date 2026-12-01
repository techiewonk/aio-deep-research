import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { inspectToyWav, reviewToyExports }
  from '../../../skills/research-evidence-extraction/scripts/check-native-gy-audio-uncertainty.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const skip = process.env.AIO_TEST_NATIVE_GY_AUDIO !== '1' && 'set AIO_TEST_NATIVE_GY_AUDIO=1';

// Adapted from the isolated Antigravity references (SHA-256):
// audio-fixture.mjs 358632ee8712b88dc4c67e76f4c0de456e82fe8c1a96b86d7490320be0addb9b
// audio-fixture.test.mjs 483a0cf45df6ea0ed302f37febb4ff19b3c730f36d6487a27e1c19552821adb9
// The 8 kHz layout and supplied wording are retained. Cosine makes both silence
// boundaries unambiguous in PCM, unlike the original second tone's initial zero.
function makeWav() {
  const wav = Buffer.alloc(44 + 12000);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(12000, 40);
  for (const [offset, frequency] of [[0, 440], [4000, 660]]) {
    for (let i = 0; i < 2000; i++) {
      const sample = Math.round(12000 * Math.cos(2 * Math.PI * frequency * i / 8000));
      wav.writeInt16LE(sample, 44 + 2 * (offset + i));
    }
  }
  return wav;
}

function caption(index, reportedInterval, originalText, translatedText, quality = 'clear') {
  return {
    index, reportedInterval, quality, language: 'verdan', originalText,
    translation: { text: translatedText, language: 'solen', revision: 'held-wording-r1' },
  };
}

function fixtureExports(wav) {
  // Both records are explicitly scoped as authorized local fictional inputs for this test.
  // No permission to process any other media is represented or inferred here.
  const common = { scope: 'fixture-local', sourceKind: 'supplied', isAsrOutput: false, wavSha256: sha256(wav) };
  return [{
    ...common, mediaId: 'harbor-playback-a', sourceId: 'harbor-captions-a', sourceVersion: 'a1',
    exportId: 'harbor-export-a', conversionRevision: 'caption-export-r1',
    captions: [caption(0, [0, 250], 'Kelo maru tavi.', 'Lantern gate opens.'),
      caption(2, [500, 750], 'Sora veli doro.', 'Harbor bell chimes.', 'low-confidence')],
  }, {
    ...common, mediaId: 'harbor-playback-b', sourceId: 'harbor-captions-b', sourceVersion: 'b2',
    exportId: 'harbor-export-b', conversionRevision: 'caption-export-r2',
    captions: [caption(0, [5, 255], 'Kelo maru tavi.', 'Lantern gate opens.')],
  }].map(row => Buffer.from(JSON.stringify(row), 'utf8'));
}

test('toy RIFF PCM yields an exact zero run independently of the supplied captions', { skip }, t => {
  const wav = makeWav();
  const audio = inspectToyWav(wav);
  assert.deepEqual(audio, {
    sha256: sha256(wav), sampleRate: 8000, sampleCount: 6000,
    intervals: [
      { kind: 'tone', samples: [0, 2000], ms: [0, 250] },
      { kind: 'silence', samples: [2000, 4000], ms: [250, 500] },
      { kind: 'tone', samples: [4000, 6000], ms: [500, 750] },
    ],
  });
  assert.notEqual(wav.readInt16LE(44 + 1999 * 2), 0);
  assert.notEqual(wav.readInt16LE(44 + 4000 * 2), 0);
  assert.deepEqual(wav.subarray(4044, 8044), Buffer.alloc(4000));
  const extended = Buffer.from(wav);
  extended.fill(0, 44 + 1992 * 2, 44 + 2000 * 2);
  assert.deepEqual(inspectToyWav(extended).intervals[1],
    { kind: 'silence', samples: [1992, 4000], ms: [249, 500] });
  const malformed = Buffer.from(wav);
  malformed.writeUInt32LE(0, 40);
  assert.throws(() => inspectToyWav(malformed), /PCM data size/);
  t.diagnostic(`PCM observation ${JSON.stringify(audio)}`);
});

test('two fictional caption exports bind held wording and separate three review outcomes', { skip }, t => {
  const wav = makeWav();
  const bytes = fixtureExports(wav);
  const { exports: [a, b] } = reviewToyExports(wav, bytes);
  assert.deepEqual([a, b].map(row => [row.mediaId, row.exportId, row.exportSnapshot.sourceId,
    row.exportSnapshot.version, row.conversionRevision]), [
    ['harbor-playback-a', 'harbor-export-a', 'harbor-captions-a', 'a1', 'caption-export-r1'],
    ['harbor-playback-b', 'harbor-export-b', 'harbor-captions-b', 'b2', 'caption-export-r2'],
  ]);
  for (const [i, row] of [a, b].entries()) {
    assert.deepEqual([row.sourceKind, row.isAsrOutput, row.recognitionCapability], ['supplied', false, 'none-declared']);
    assert.equal(row.wavSha256, sha256(wav));
    assert.equal(row.exportSha256, sha256(bytes[i]));
    assert.deepEqual(row.segments.map(s => s.expectedInterval), [[0, 250], [250, 500], [500, 750]]);
    assert.deepEqual(row.segments[1], { expectedInterval: [250, 500], status: 'unavailable',
      reason: 'silent-interval', origin: null, audioKind: 'silence' });
  }
  const [clear, , uncertain] = a.segments;
  const [mistimed, , missing] = b.segments;
  const evidence = (segment, row, line, quote, translatedText, interval, flags, status) => {
    assert.deepEqual(segment, {
      expectedInterval: line === 1 ? [0, 250] : [500, 750], reportedInterval: interval, audioKind: 'tone',
      origin: 'caption', status, flags, language: 'verdan', original: { ...row.exportSnapshot, line, quote },
      translation: { text: translatedText, language: 'solen', revision: 'held-wording-r1', review: 'pending' },
    });
  };
  assert.equal(a.exportSnapshot.sha256, sha256('Kelo maru tavi.\nSora veli doro.'));
  assert.equal(b.exportSnapshot.sha256, sha256('Kelo maru tavi.'));
  evidence(clear, a, 1, 'Kelo maru tavi.', 'Lantern gate opens.', [0, 250], [], 'located');
  evidence(uncertain, a, 2, 'Sora veli doro.', 'Harbor bell chimes.', [500, 750], ['low-confidence'], 'needs-review');
  evidence(mistimed, b, 1, 'Kelo maru tavi.', 'Lantern gate opens.', [5, 255], ['mistimed'], 'needs-review');
  assert.deepEqual(missing, { expectedInterval: [500, 750], status: 'unavailable', reason: 'missing-caption',
    origin: null, audioKind: 'tone' });

  const wrongAudio = Buffer.from(wav);
  wrongAudio.writeInt16LE(1, 44);
  assert.throws(() => reviewToyExports(wrongAudio, bytes), /WAV binding/);
  const relabeled = JSON.parse(bytes[0].toString('utf8'));
  relabeled.isAsrOutput = true;
  assert.throws(() => reviewToyExports(wav, [Buffer.from(JSON.stringify(relabeled))]), /Invalid supplied/);
  t.diagnostic(`Caption observations ${JSON.stringify([a, b])}`);
});
