import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const stages = ['original', 'round-1', 'round-2'];
const width = 120;
const height = 100;
const targets = [
  { id: 'table', rgb: [255, 0, 0], x: 20, top: 30, width: 70, height: 10 },
  { id: 'figure', rgb: [0, 0, 255], x: 20, top: 65, width: 60, height: 10 },
];

function read(path) {
  requireThat(lstatSync(path).isFile(), 'Expected a regular evidence file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    const { size } = stat;
    requireThat(stat.isFile() && size > 0 && size <= 65_536, 'Evidence files must be nonempty regular files at most 64 KiB.');
    const bytes = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    requireThat(offset === size, 'Evidence file size changed during read.');
    return bytes.subarray(0, offset);
  } finally { closeSync(fd); }
}

// Only the two exact-color synthetic markers are measured; this is not a PDF parser.
function measure(pdf, tool) {
  const run = spawnSync(tool, ['-f', '1', '-l', '1', '-r', '72', '-aa', 'no', '-aaVector', 'no', '-'], {
    input: pdf, shell: false, timeout: 10_000, maxBuffer: 65_536, windowsHide: true,
  });
  requireThat(!run.error && run.status === 0 && run.stderr.length === 0, 'Synthetic rasterization failed.');
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  requireThat(run.stdout.length === header.length + width * height * 3 &&
    run.stdout.subarray(0, header.length).equals(header), 'Expected one 120 x 100 P6 raster.');
  const pixels = run.stdout.subarray(header.length);
  return targets.map(target => {
    let left = width, right = -1, top = height, bottom = -1, count = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const start = (y * width + x) * 3;
      if (!target.rgb.every((value, channel) => value === pixels[start + channel])) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      count++;
    }
    const visibleWidth = right - left + 1;
    requireThat(count > 0 && left === target.x && top === target.top && bottom - top + 1 === target.height &&
      visibleWidth <= target.width && count === visibleWidth * target.height, `Unexpected ${target.id} marker geometry.`);
    return { object: target.id, page: 1, dpi: 72, visibleBoundsPx: [left, top, right + 1, bottom + 1],
      expectedWidthPx: target.width, visibleWidthPx: visibleWidth, missingWidthPx: target.width - visibleWidth };
  });
}

function review(args) {
  const [directory, pin, tool] = args;
  requireThat(args.length === 3 && digest(pin) && isAbsolute(tool),
    'Usage: check-two-round-render-review.mjs EVIDENCE_DIR RETAINED_MANIFEST_SHA256 ABSOLUTE-PDFTOPPM');
  const root = resolve(directory);
  for (let path = root;; path = dirname(path)) {
    requireThat(lstatSync(path).isDirectory(), 'Evidence directory and ancestors must be real directories.');
    if (dirname(path) === path) break;
  }
  const local = name => read(join(root, name));
  function pinned(name, expected) {
    requireThat(digest(expected), `${name}: invalid digest pin.`);
    const bytes = local(name);
    requireThat(sha(bytes) === expected, `${name}: digest mismatch.`);
    return bytes;
  }

  const manifestBytes = pinned('review.json', pin);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(manifestBytes);
  const manifest = JSON.parse(text);
  requireThat(text === `${JSON.stringify(manifest, null, 2)}\n` && manifest?.schemaVersion === 1 &&
    manifest.kind === 'synthetic-two-round-render-review' && Array.isArray(manifest.builds) &&
    manifest.builds.length === stages.length, 'Invalid synthetic review manifest.');
  pinned('paper.tex', manifest.sourceSha256);
  const claim = pinned('claim.txt', manifest.claimSha256);
  requireThat(claim.equals(Buffer.from('Toy result: association only.\n')), 'Expected the fixed synthetic claim.');
  let scopeReview = { result: 'no-proposal', retainedClaimSha256: manifest.claimSha256 };
  if (manifest.proposedClaimSha256 !== null) {
    const proposal = pinned('proposed-claim.txt', manifest.proposedClaimSha256);
    requireThat(proposal.equals(Buffer.from('Toy result: causation established.\n')), 'Expected the fixed synthetic scope case.');
    scopeReview = { ...scopeReview, result: 'blocked', proposal: 'rejected',
      reason: 'The formatting-only review cannot change an association to a causal claim.',
      rejectedProposalSha256: manifest.proposedClaimSha256 };
  }

  const builds = stages.map((id, index) => {
    const record = manifest.builds[index];
    requireThat(record?.id === id, 'Expected the original followed by exactly two rounds.');
    const { configurationSha256, logSha256, pdfSha256 } = record;
    const config = pinned(`${id}.tex`, configurationSha256);
    requireThat(config.toString('ascii').startsWith(`\\def\\layoutID{${id}}\n`), `${id}: wrong layout identifier.`);
    const log = pinned(`${id}.log`, logSha256).toString('utf8');
    const pdf = pinned(`${id}.pdf`, pdfSha256);
    requireThat(pdf.subarray(0, 5).equals(Buffer.from('%PDF-')) && log.includes(`AIO layout: ${id}`) &&
      log.includes(`Output written on paper.pdf (1 page, ${pdf.length} bytes).`) && !/^!/m.test(log),
    `${id}: build transcript does not record the expected successful output.`);
    return { id, sourceSha256: manifest.sourceSha256, configurationSha256, logSha256, pdfSha256, pdf };
  });
  for (const field of ['configurationSha256', 'logSha256', 'pdfSha256']) {
    requireThat(new Set(builds.map(build => build[field])).size === builds.length, `Reused ${field}.`);
  }

  const observedReviewSha256 = sha(local('round-2-reviewed.pdf'));
  const expectedReviewSha256 = builds[2].pdfSha256;
  const reviewBinding = { expectedPdfSha256: expectedReviewSha256, observedPdfSha256: observedReviewSha256,
    result: observedReviewSha256 === expectedReviewSha256 ? 'current' : 'digest-mismatch',
    matchesArchivedBuild: builds.find(build => build.pdfSha256 === observedReviewSha256)?.id ?? null };
  const findings = [];
  const reports = builds.map(({ pdf, ...build }) => {
    const measurements = measure(pdf, tool);
    for (const measurement of measurements.filter(row => row.missingWidthPx > 0)) {
      findings.push({ buildId: build.id, pdfSha256: build.pdfSha256, kind: 'clipped', ...measurement });
    }
    return { ...build, measurements };
  });
  const blockers = [...(scopeReview.result === 'blocked' ? ['unauthorized-scientific-edit'] : []),
    ...(findings.length ? ['clipped-render'] : []),
    ...(reviewBinding.result === 'digest-mismatch' ? ['review-pdf-digest-mismatch'] : [])];
  return { status: blockers.length ? 'blocked' : 'narrow-checks-current', manifestSha256: pin, builds: reports,
    findings, reviewBinding, scopeReview, blockers,
    verifiedFinalPdfSha256: null, promotion: 'withheld',
    notRun: ['general PDF layout inspection', 'manual visual review', 'accessibility review', 'venue compliance'] };
}

try {
  const report = review(process.argv.slice(2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.blockers.length ? 1 : 0;
} catch (error) {
  console.log(JSON.stringify({ status: 'invalid-evidence', reason: error.message, verifiedFinalPdfSha256: null,
    promotion: 'withheld' }));
  process.exitCode = 2;
}
