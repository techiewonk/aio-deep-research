import { Buffer } from 'node:buffer';
import { digest } from './held-text-pins.mjs';
import { timedTranscriptHandoff } from './check-partial-held-evidence-handoffs.mjs';

// This is a checker for the canonical toy WAV, not a general-purpose decoder or VAD.
export function inspectToyWav(wav) {
  const tag = offset => wav.toString('ascii', offset, offset + 4);
  if (!Buffer.isBuffer(wav) || wav.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE' ||
      tag(12) !== 'fmt ' || tag(36) !== 'data' || wav.readUInt32LE(4) !== wav.length - 8 ||
      wav.readUInt32LE(16) !== 16 || wav.readUInt16LE(20) !== 1 || wav.readUInt16LE(22) !== 1 ||
      wav.readUInt16LE(32) !== 2 || wav.readUInt16LE(34) !== 16) throw new Error('Invalid toy PCM header');
  const sampleRate = wav.readUInt32LE(24);
  const dataBytes = wav.readUInt32LE(40);
  if (!sampleRate || wav.readUInt32LE(28) !== sampleRate * 2 || dataBytes !== wav.length - 44 || dataBytes % 2) {
    throw new Error('Invalid toy PCM data size or rate');
  }
  const sampleCount = dataBytes / 2;
  const zeroRuns = [];
  let start = null;
  for (let frame = 0; frame <= sampleCount; frame++) {
    if (frame < sampleCount && wav.readInt16LE(44 + frame * 2) === 0) {
      start ??= frame;
    } else if (start !== null) {
      // Ignore isolated tone zero crossings; the fixture has one sustained zero run.
      if ((frame - start) * 1000 >= sampleRate * 20) zeroRuns.push([start, frame]);
      start = null;
    }
  }
  if (zeroRuns.length !== 1 || zeroRuns[0][0] === 0 || zeroRuns[0][1] === sampleCount) {
    throw new Error('Expected one sustained interior zero run');
  }
  const [firstZero, afterSilence] = zeroRuns[0];
  const boundaries = [0, firstZero, afterSilence, sampleCount];
  const ms = frame => frame * 1000 / sampleRate;
  if (!boundaries.every(frame => Number.isSafeInteger(ms(frame)))) throw new Error('Expected whole-ms boundaries');
  return {
    sha256: digest(wav), sampleRate, sampleCount,
    intervals: ['tone', 'silence', 'tone'].map((kind, i) => ({
      kind, samples: boundaries.slice(i, i + 2), ms: boundaries.slice(i, i + 2).map(ms),
    })),
  };
}

export function reviewToyExports(wav, exports) {
  const audio = inspectToyWav(wav);
  const prepared = exports.map(bytes => {
    const row = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (row.scope !== 'fixture-local' || row.sourceKind !== 'supplied' || row.isAsrOutput !== false ||
        row.wavSha256 !== audio.sha256 || !Array.isArray(row.captions) ||
        row.captions.some(caption => audio.intervals[caption.index]?.kind !== 'tone' ||
          !['clear', 'low-confidence'].includes(caption.quality) || typeof caption.originalText !== 'string' ||
          /[\r\n]/.test(caption.originalText) || caption.translation == null)) {
      throw new Error('Invalid supplied toy captions or WAV binding');
    }
    const text = row.captions.map(caption => caption.originalText).join('\n');
    return {
      exportSha256: digest(bytes),
      input: {
        scope: row.scope, mediaId: row.mediaId, playlistId: null, exportId: row.exportId,
        conversionRevision: row.conversionRevision, recognitionCapability: 'none-declared',
        source: { sourceId: row.sourceId, version: row.sourceVersion, text, sha256: digest(text) },
        expected: audio.intervals.map(interval => interval.ms),
        segments: row.captions.map((caption, i) => ({
          index: caption.index, reportedInterval: caption.reportedInterval, language: caption.language,
          quality: caption.quality, origin: 'caption', line: i + 1, quote: caption.originalText,
          translation: caption.translation,
        })),
      },
    };
  });
  const reports = timedTranscriptHandoff(prepared.map(row => row.input));
  return {
    audio,
    exports: reports.map((report, i) => ({
      ...report, exportSha256: prepared[i].exportSha256, wavSha256: audio.sha256,
      sourceKind: 'supplied', isAsrOutput: false,
      segments: report.segments.map((segment, j) => ({
        ...segment, audioKind: audio.intervals[j].kind,
        ...(segment.origin === null && {
          reason: audio.intervals[j].kind === 'silence' ? 'silent-interval' : 'missing-caption',
        }),
      })),
    })),
  };
}
