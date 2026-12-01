import { createHash } from 'node:crypto';

const digest = text => createHash('sha256').update(text).digest('hex');
const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const se = xs => xs.length < 2 ? null : Math.sqrt(
  xs.reduce((sum, x) => sum + (x - mean(xs)) ** 2, 0) / (xs.length * (xs.length - 1)),
);

function pinnedBlock(markdown, tag, pin) {
  if (typeof markdown !== 'string' || Buffer.byteLength(markdown) > 16 * 1024) {
    throw new Error('Expected a fixture of at most 16 KiB');
  }
  const lines = markdown.replaceAll('\r\n', '\n').split('\n');
  const marker = `\`\`\`${tag}`;
  const start = lines.indexOf(marker);
  const end = lines.indexOf('```', start + 1);
  if (start < 0 || start !== lines.lastIndexOf(marker) || end < 0) throw new Error(`Expected one closed ${tag} block`);
  const payload = lines.slice(start + 1, end).join('\n');
  if (digest(payload) !== pin) throw new Error(`Pinned ${tag} fixture digest mismatch`);
  return { data: JSON.parse(payload), fixtureSha256: pin };
}

function route(input) {
  const routes = [
    [input.timing === 'staggered-adoption', 'did'],
    [input.assignment === 'randomized-encouragement', 'iv'],
    [input.assignment === 'running-variable-cutoff', 'rd'],
    [input.design === 'donor-pre-fit', 'donor-fit'],
  ].filter(([match]) => match);
  if (routes.length !== 1) throw new Error('Expected exactly one supported source of comparison');
  return routes[0][1];
}

function decision(blockers) {
  return { blockers, designReview: blockers.length ? 'held' : 'clean-toy-specification', causalWording: 'blocked' };
}

function didLedger(data, variant, dropPair = null) {
  const { adoption, periods, pairs, placeboTolerance } = data;
  const { comparisonAdoptions, anticipation, preShift = 0, anticipationShift = 0 } = data.variants[variant];
  const baseline = 1;
  const outcomes = pairs.map(([id, adopter, comparison], i) => {
    const comparisonAdoption = comparisonAdoptions[i];
    return { id, adopter: [adopter[0] + preShift, ...adopter.slice(1)], adoption: comparisonAdoption,
      comparison: comparison.map((y, j) => Number.isInteger(comparisonAdoption) &&
        periods[j] >= comparisonAdoption - anticipation && periods[j] < comparisonAdoption ? y + anticipationShift : y),
    };
  }).filter(row => row.id !== dropPair);
  const gap = (row, from, to) => row.adopter[to] - row.adopter[from] - (row.comparison[to] - row.comparison[from]);
  const horizons = periods.slice(2).map((period, index) => {
    const target = index + 2;
    const comparisonTiming = outcomes.map(row => ({ id: row.id, ...(row.adoption === undefined ? {} : { adoption: row.adoption }),
      status: row.adoption === undefined ? 'missing-adoption'
        : row.adoption === null || period < row.adoption - anticipation ? 'eligible'
          : period >= row.adoption ? 'already-treated' : 'anticipation-window' }));
    const eligible = outcomes.filter((_, i) => comparisonTiming[i].status === 'eligible');
    const placebo = eligible.length ? mean(eligible.map(row => gap(row, 0, baseline))) : null;
    const pairContrasts = eligible.map(row => gap(row, baseline, target));
    const blockers = [];
    const incomplete = comparisonTiming.some(row => row.status === 'missing-adoption');
    if (incomplete) blockers.push('incomplete-adoption-cohorts');
    if (eligible.length === 0) blockers.push('no-eligible-comparison-cohort');
    else if (eligible.length < 2) blockers.push('too-few-independent-pairs');
    if (placebo !== null && Math.abs(placebo) > placeboTolerance) blockers.push('failed-pre-period-placebo');
    return {
      period, eventTime: period - adoption, comparisonTiming, eligible: eligible.map(row => row.id),
      placebo: { statistic: placebo, tolerance: placeboTolerance, threat: 'pretrend or anticipation', baselineEventTime: periods[baseline] - adoption,
        fromEventTime: periods[0] - adoption },
      naivePoint: mean(outcomes.map(row => gap(row, baseline, target))),
      matchedPoint: !incomplete && pairContrasts.length ? mean(pairContrasts) : null, pairContrasts,
      pairSE: incomplete ? null : se(pairContrasts), ...decision(blockers),
    };
  });
  return {
    route: route(data), baselinePeriod: periods[baseline], anticipation,
    estimand: 'Adopting cohort mean effect by horizon among supported matched clusters',
    estimator: 'Equal-weight cohort-time matched-pair difference-in-differences',
    uncertainty: 'Sample standard error across independent cluster-pair contrasts', horizons,
  };
}

function ratioLedger(first, reduced) {
  const firstStage = mean(first);
  const reducedForm = mean(reduced);
  const point = firstStage === 0 ? null : reducedForm / firstStage;
  return { firstStage, reducedForm, point,
    deltaSE: point === null ? null : se(reduced.map((y, i) => (y - point * first[i]) / firstStage)) };
}

function ivLedger(data, variant) {
  const blocks = data[variant].map(([id, d0, d1, y0, y1]) => ({ id, uptakeGap: (d1 - d0) / data.armSize, outcomeGap: y1 - y0 }));
  const uptake = blocks.map(row => row.uptakeGap);
  const outcome = blocks.map(row => row.outcomeGap);
  const { firstStage, reducedForm, point, deltaSE } = ratioLedger(uptake, outcome);
  const firstStageSE = se(uptake);
  const stageF = firstStageSE > 0 ? (firstStage / firstStageSE) ** 2 : null;
  const strong = stageF !== null && stageF >= data.minStageF;
  return {
    route: route(data), blocks, firstStage, firstStageSE, reducedForm, reducedFormSE: se(outcome),
    stageF, minimumStageF: data.minStageF, diagnosticPoint: point,
    routine2SLS: strong ? { point, deltaSE } : null,
    estimand: 'Encouragement-complier local mean effect under IV assumptions',
    estimator: 'Block-balanced single-instrument 2SLS (reduced form divided by first stage)',
    uncertainty: 'Independent-block delta standard error; withhold routine inference below the strength screen',
    ...decision(strong ? [] : ['weak-first-stage']),
  };
}

function cutoffRows(rows, cutoff, bandwidth) {
  return [rows.filter(([x]) => x >= cutoff - bandwidth && x < cutoff),
    rows.filter(([x]) => x >= cutoff && x <= cutoff + bandwidth)];
}

function rdWindow(data, rows, mode, cutoff, bandwidth) {
  const [left, right] = cutoffRows(rows, cutoff, bandwidth);
  const counts = [left.length, right.length];
  if (!counts.every(Boolean)) return { cutoff, bandwidth, counts, outcomeJump: null, uptakeJump: null, covariateJump: null, point: null, blockSE: null };
  const jump = col => mean(right.map(row => row[col])) - mean(left.map(row => row[col]));
  const outcomeJumps = data.blocks.map(shift => jump(1) + (cutoff === data.threshold ? shift : 0));
  const uptakeJump = jump(2);
  const ratio = mode === 'fuzzy' ? ratioLedger(outcomeJumps.map(() => uptakeJump), outcomeJumps) : null;
  return { cutoff, bandwidth, counts, outcomeJump: mean(outcomeJumps), uptakeJump, covariateJump: jump(3),
    point: ratio ? ratio.point : mean(outcomeJumps), blockSE: ratio ? ratio.deltaSE : se(outcomeJumps) };
}

function cutoffFixtureRows(data, mode, variant) {
  return variant === 'manipulated' ? [...data[mode], data.manipulatedRightRow.map((value, i) => i === 2 && mode === 'sharp' ? 1 : value)]
    : variant === 'one-sided' ? data[mode].filter(([x]) => x > data.threshold) : data[mode];
}

function rdLedger(data, mode, variant) {
  const rows = cutoffFixtureRows(data, mode, variant);
  const main = rdWindow(data, rows, mode, data.threshold, data.bandwidth);
  const sensitivity = rdWindow(data, rows, mode, data.threshold, data.narrow);
  const placebo = rdWindow(data, rows, 'sharp', data.placeboCutoff, data.bandwidth);
  const blockers = [];
  if (!main.counts.every(Boolean)) blockers.push('missing-cutoff-side');
  else {
    if (Math.max(...main.counts) / Math.min(...main.counts) > data.maxCountRatio) blockers.push('near-cutoff-count-imbalance');
    if (Math.abs(main.covariateJump) > data.balanceTolerance) blockers.push('baseline-covariate-imbalance');
    if (mode === 'fuzzy' && Math.abs(main.uptakeJump) < data.minUptakeJump) blockers.push('weak-cutoff-uptake-jump');
  }
  if (placebo.outcomeJump === null) blockers.push('unsupported-placebo-cutoff');
  else if (Math.abs(placebo.outcomeJump) > data.placeboTolerance) blockers.push('failed-placebo-cutoff');
  return {
    route: route(data), mode, main, sensitivity, placebo,
    estimand: mode === 'fuzzy' ? 'Local complier effect at the cutoff under fuzzy RD assumptions' : 'Local effect at the cutoff under sharp RD assumptions',
    estimator: mode === 'fuzzy' ? 'Ratio of local side-mean jumps' : 'Local side-mean outcome jump',
    uncertainty: 'Independent-block standard error of the sharp contrast or fuzzy delta contrast',
    ...decision(blockers),
  };
}

function firstFixture(markdown) {
  return pinnedBlock(markdown, 'quasi-experimental-review-v1',
    'e5ce362ce08eec138b2278f2dd914431f42dda6c65b166a238cad4e28f784de3');
}

export function replayFirst(markdown) {
  const { data, fixtureSha256 } = firstFixture(markdown);
  const { revision, did, iv, rd } = data;
  return { revision, fixtureSha256,
    did: Object.fromEntries(Object.keys(did.variants).map(key => [key, didLedger(did, key)])),
    iv: { strong: ivLedger(iv, 'strong'), weak: ivLedger(iv, 'weak') },
    rd: { sharp: rdLedger(rd, 'sharp', 'clean'), fuzzy: rdLedger(rd, 'fuzzy', 'clean'),
      manipulated: rdLedger(rd, 'fuzzy', 'manipulated'), manipulatedSharp: rdLedger(rd, 'sharp', 'manipulated') },
  };
}

function donorWindow(data, split) {
  const pre = data.periods.filter(t => t >= split - data.width && t < split);
  const post = data.periods.filter(t => t >= split && t < split + data.width);
  const candidates = data.donors.map(({ id, exposedAt, values }) => {
    const eligible = exposedAt === null || exposedAt > post.at(-1);
    const gap = t => data.treated[t] - values[t];
    const preRMSE = eligible ? Math.sqrt(mean(pre.map(t => gap(t) ** 2))) : null;
    const supported = eligible && preRMSE <= data.maxRMSE;
    return { id, exposedAt, eligible, preRMSE, supported,
      reason: !eligible ? 'exposure-in-fit-or-score-window' : !supported ? 'poor-pre-fit' : null,
      scoreGaps: supported ? post.map(gap) : null,
    };
  });
  const best = candidates.filter(row => row.supported).sort((a, b) => a.preRMSE - b.preRMSE)[0];
  return { split, pre, post, maxRMSE: data.maxRMSE, fitMetric: 'pre-period RMSE',
    selected: best?.id ?? null, scoreGaps: best?.scoreGaps ?? null,
    candidates: candidates.map(row => ({ ...row, weight: Number(row.id === best?.id) })),
  };
}

function donorLedger(data) {
  const main = donorWindow(data, data.treatedAt);
  const placebo = donorWindow(data, data.placeboAt);
  const chosenPlacebo = placebo.candidates.find(row => row.id === main.selected);
  const blockers = [];
  if (!main.selected) blockers.push('no-donor-with-pre-treatment-support');
  else if (!chosenPlacebo?.supported) blockers.push('unsupported-in-time-placebo');
  else if (chosenPlacebo.scoreGaps.some(gap => Math.abs(gap) > data.maxPlaceboGap)) blockers.push('failed-in-time-placebo');
  return {
    route: route(data), main, placebo, placeboGapTolerance: data.maxPlaceboGap,
    estimand: 'Treated-series mean gap against a supported untreated counterfactual over the observed post window',
    estimator: 'One-hot minimum pre-RMSE eligible donor; equal time weights',
    uncertainty: 'No inferential interval; descriptive same-width in-time placebo gaps only',
    descriptiveGaps: main.scoreGaps, causalGap: null, ...decision(blockers),
  };
}

function handoff(methodInputs, receipt) {
  const spec = { estimand: receipt.estimand, estimator: receipt.estimator, uncertainty: receipt.uncertainty };
  const { blockers, designReview, causalWording } = receipt.horizons?.[0] ?? receipt;
  return { method: receipt.route, inputs: methodInputs, spec, blockers, designReview, causalWording };
}

export function replaySecond(markdown) {
  const { data, fixtureSha256 } = pinnedBlock(markdown, 'quasi-experimental-handoff-v1',
    '9f38f5d289759308df79982c350744de21b34ca2f88d8b3fe0939976fd2ac5ef');
  const base = firstFixture(markdown);
  const source = { designRevision: base.data.revision, fixtureSha256: base.fixtureSha256 };
  const review = { handoffRevision: data.revision, fixtureSha256 };
  const { did, iv, rd } = base.data;
  const incomplete = { ...did, variants: { incomplete: data.incompleteTiming } };
  const donorHeld = { ...data.donor, donors: data.donor.donors.map(row =>
    row.id === data.donor.heldExposure.id ? { ...row, ...data.donor.heldExposure } : row) };
  const didReview = didLedger(incomplete, 'incomplete');
  const cutoffReview = rdLedger(rd, 'sharp', 'one-sided');
  const donorReview = donorLedger(donorHeld);
  const ivReplays = Object.fromEntries(['strong', 'weak'].map(variant => {
    const receipt = ivLedger(iv, variant);
    const origin = { ...source, variant };
    return [variant, { ...receipt, trace: {
      firstStage: { origin, value: receipt.firstStage }, reducedForm: { origin, value: receipt.reducedForm },
      twoStageLeastSquares: { origin, diagnosticPoint: receipt.diagnosticPoint, routine: receipt.routine2SLS },
    } }];
  }));
  return { schemaVersion: 1, source, review,
    handoffs: {
      did: { ...handoff(incomplete, didReview), result: didReview.horizons[0] },
      cutoff: { ...handoff({ threshold: rd.threshold, bandwidth: rd.bandwidth,
        rows: cutoffFixtureRows(rd, 'sharp', 'one-sided') }, cutoffReview), result: cutoffReview.main },
      donor: { ...handoff(donorHeld, donorReview), result: donorReview.main },
    },
    iv: ivReplays,
    robustness: { source, review,
      primary: didLedger(did, 'placebo').horizons[0],
      sensitivity: { omittedPair: data.dropPair, result: didLedger(did, 'placebo', data.dropPair).horizons[0] },
    },
    donor: { supported: donorLedger(data.donor), held: donorReview },
  };
}
