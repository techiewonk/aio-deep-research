import { jsonDigest as hash } from './fixture-digests.mjs';
import { token, unique } from './fixture-tokens.mjs';

export function sampleMatrixReceipt({ study, samples, platforms, matrix }) {
  const isToken = value => typeof value === 'string' && token.test(value);
  if (![study?.id, study?.revision].every(isToken) || platforms.some(row => !isToken(row.release))) {
    throw new Error('Missing study or platform revision pin');
  }
  const sampleById = unique(samples, 'sample');
  const platformById = unique(platforms, 'platform');
  unique(matrix, 'sample');
  const seen = new Set();
  const linked = [], issues = [];
  matrix.forEach((row, index) => {
    const sample = sampleById.get(row.sample);
    if (!sample) {
      issues.push({ kind: 'orphan-matrix-row', sample: row.sample, index });
      return;
    }
    seen.add(row.sample);
    const platform = platformById.get(sample.platform);
    if (sample.study !== study.id || sample.studyRevision !== study.revision) {
      issues.push({ kind: 'study-revision-mismatch', sample: row.sample, expected: study.revision, actual: sample.studyRevision });
    } else if (!platform || row.platform !== sample.platform) {
      issues.push({ kind: 'platform-link-mismatch', sample: row.sample, expected: sample.platform, actual: row.platform });
    } else if (row.release !== platform.release || sample.release !== platform.release) {
      issues.push({ kind: 'platform-release-mismatch', sample: row.sample, expected: platform.release,
        matrixRelease: row.release, sampleRelease: sample.release });
    } else {
      linked.push({ sample: row.sample, index, platform: platform.platform, release: platform.release });
    }
  });
  for (const sample of samples) if (!seen.has(sample.sample)) issues.push({ kind: 'sample-without-matrix-row', sample: sample.sample });
  return { inputs: { studySha256: hash(study), samplesSha256: hash(samples), platformsSha256: hash(platforms), matrixSha256: hash(matrix) },
    counts: { matrix: matrix.length, samples: samples.length, linked: linked.length, flaggedRows: matrix.length - linked.length, missingRows: samples.length - seen.size },
    linked, issues };
}
