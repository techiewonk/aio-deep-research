import { readFileSync } from 'node:fs';

const fixture = new URL('../assets/qualitative-replay-and-rival-readings.md', import.meta.url);
const nfc = text => text.normalize('NFC');
const foldAccents = text => text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');

function switching({ goal, proposedCriterion, records }) {
  return {
    goal,
    abandonment: records.filter(r => r.kind === 'episode' && r.used && r.stopped && r.trigger),
    nonAdoption: records.filter(r => r.kind === 'episode' && !r.used),
    requests: records.filter(r => r.kind === 'request'),
    adoption: { criterion: proposedCriterion, evidence: [], status: 'untested' },
  };
}

function normalization({ languageTagsVersion, rows, contrasts }) {
  const tokens = rows.map(([locator, language, raw]) => ({ locator, language, raw,
    baseline: nfc(raw), alternate: foldAccents(raw) }));
  const byLocator = new Map(tokens.map(row => [row.locator, row]));
  return { languageTagsVersion, baselineVersion: 'nfc/1', alternateVersion: 'nfd-drop-marks-nfc/1', tokens,
    comparisons: contrasts.map(([left, right, distinction]) => {
      const a = byLocator.get(left);
      const b = byLocator.get(right);
      if (a.language !== b.language) throw new Error('Compare lexical contrasts within a language.');
      return { locators: [left, right], distinction, baselineDistinct: a.baseline !== b.baseline,
        alternateDistinct: a.alternate !== b.alternate };
    }) };
}

function interview({ lines, prompts, answers, brief }) {
  const byLocator = new Map(lines.map(([locator, ...fields]) => [locator, fields]));
  const knownPrompts = new Map(prompts);
  const matched = new Map();
  const rejected = [];
  for (const [id, locator, quote] of answers) {
    const [sourceId, permitted, sourceText] = byLocator.get(locator) ?? [];
    const reason = permitted !== true ? 'locator-not-permitted'
      : !knownPrompts.has(id) || id !== sourceId ? 'prompt-mismatch'
      : quote !== sourceText ? 'quotation-mismatch'
      : matched.has(id) ? 'duplicate-answer' : null;
    if (reason) rejected.push({ id, reason });
    else matched.set(id, { locator, quote });
  }
  const response = matched.get('Q1');
  if (!response?.quote.includes(brief.barrier) || !response.quote.includes(brief.workaround)) {
    throw new Error('Brief statements must occur in the accepted fixture answer.');
  }
  return { handoff: prompts.map(([id, prompt]) => ({ id, prompt,
    status: matched.has(id) ? 'source-matched-in-fixture' : 'unanswered', answer: matched.get(id) ?? null })),
    rejected,
    brief: { barrier: { text: brief.barrier, locator: response.locator, status: 'stated' },
      workaround: { text: brief.workaround, locator: response.locator, status: 'stated' },
      goal: { text: brief.inferredGoal, context: response.locator, status: 'inferred', followUp: brief.followUp } } };
}

function social({ cap, queries, captures, unavailable }) {
  const coverage = queries.map(([exportId, alias, from, through, state, eligibleBeforeCap], query) => {
    const count = captures.filter(c => c.query === query).length;
    if (state === 'saved' && count > eligibleBeforeCap) throw new Error('Capture count exceeds eligible denominator.');
    if (state !== 'saved' && count) throw new Error('Failed queries cannot supply captures.');
    return { exportId, alias, from, through, state, eligibleBeforeCap, selected: state === 'saved' ? count : null };
  });
  if (captures.length > cap || new Set(captures.map(c => c.id)).size !== captures.length) {
    throw new Error('Expected unique captures within the declared cap.');
  }
  const canonical = new Map();
  for (const capture of captures) {
    const row = coverage[capture.query];
    if (capture.date < row.from || capture.date > row.through) throw new Error('Capture outside saved window.');
    if (!canonical.has(capture.thread)) canonical.set(capture.thread, []);
    canonical.get(capture.thread).push(capture);
  }
  return { cap, selectedCaptures: captures.length, coverage, unavailable,
    distinctEligibleThreads: canonical.size,
    threads: [...canonical].map(([thread, evidence]) => ({ thread, evidence: evidence.map(c => ({ ...c,
      likesStatus: c.likes === null ? 'withheld' : 'observed' })) })),
    mostLikedCapture: captures.filter(c => c.likes !== null).sort((a, b) => b.likes - a.likes)[0]?.id ?? null,
    populationPrevalence: null };
}

function textRoutes({ corpus, runs, measurement, heldOut }) {
  const documents = new Map(corpus.map(([locator, stratum, passage]) => [locator, { locator, stratum, passage }]));
  const strata = ['desk', 'remote'];
  const denominator = strata.map(key => corpus.filter(([, stratum]) => stratum === key).length);
  const keys = [...new Set(runs.flatMap(run => run.topics.map(([, match]) => match)))];
  const variants = runs.map(({ seed, k, topics }) => ({ seed, k, topics: Object.fromEntries(keys.map(match => {
    const topic = topics.find(([, key]) => key === match);
    if (!topic) return [match, { status: 'absent', association: null }];
    const [id, , memberIds] = topic;
    const members = [...new Set(memberIds)].map(locator => documents.get(locator));
    const numerator = strata.map(key => members.filter(row => row.stratum === key).length);
    const proportions = numerator.map((n, i) => denominator[i] ? n / denominator[i] : null);
    return [match, { status: 'present', id, representatives: members,
      association: { numerator, denominator, difference: proportions.includes(null) ? null : proportions[0] - proportions[1] } }];
  })) }));
  const exactMatches = measurement.filter(([, reference, assigned]) => reference === assigned).length;
  const baseline = variants[0];
  const sensitivity = variants.slice(1).map(run => ({ seed: run.seed, k: run.k,
    changed: run.seed === baseline.seed ? 'topic-count' : 'seed',
    lost: keys.filter(key => baseline.topics[key].status === 'present' && run.topics[key].status === 'absent'),
    sameMembers: keys.filter(key => {
      const before = baseline.topics[key].representatives;
      const after = run.topics[key].representatives;
      return before && after && before.length === after.length &&
        after.every(row => before.some(b => b.locator === row.locator));
    }) }));
  return { discovery: { origin: 'supplied-fictional-assignments', strata, variants, sensitivity },
    measurement: { origin: 'fictional-reference-labels', rows: measurement, exactMatches,
      pairs: measurement.length, humanAgreement: null },
    prediction: { status: 'not-evaluated', referenceRows: heldOut, predictions: null, metric: null } };
}

function framing({ passages, decision, rival }) {
  const evidence = passages.map(([locator, frame, text]) => ({ locator, frame, text }));
  const efficiency = evidence.filter(row => row.frame === 'efficiency');
  const access = evidence.filter(row => row.frame === 'access');
  return { recurrence: { efficiency: efficiency.length, access: access.length, eligible: evidence.length },
    efficiency, access, decision, rival: { interpretation: rival, locators: [...efficiency, ...access].map(r => r.locator) },
    significanceRank: null };
}

function coding({ old, proposed, ownerReview, split, units, mapVersion }) {
  const [label, replacements] = split;
  const rows = units.map(([locator, code, contrary, text]) => ({ locator, code, contrary, text }));
  return { old, proposed, ownerReview, split: { label, replacements },
    affected: rows.filter(row => row.code === label), contrary: rows.filter(row => row.contrary),
    oldMap: { version: mapVersion, statusForProposedCodebook: mapVersion === proposed ? 'same-version' : 'stale' },
    promotion: 'pending-owner-review-and-recoding' };
}

const ratio = (numerator, denominator) => ({ numerator, denominator, value: denominator ? numerator / denominator : null });

function qca({ cases, primary, sensitivity }) {
  const calibrate = ([aThreshold, bThreshold]) => {
    const calibrated = cases.map(([locator, a, b, outcome]) => ({ locator,
      config: `${Number(a >= aThreshold)}${Number(b >= bThreshold)}`, outcome }));
    const table = [...new Set(calibrated.map(row => row.config))].sort().map(config => {
      const rows = calibrated.filter(row => row.config === config);
      return { config, rows, contradictory: new Set(rows.map(row => row.outcome)).size > 1 };
    });
    const conjunction = calibrated.filter(r => r.config === '11');
    const positiveOutcome = calibrated.filter(r => r.outcome === 1);
    const overlap = conjunction.filter(r => r.outcome === 1).length;
    return { anchors: [aThreshold, bThreshold], table,
      necessity: { consistency: ratio(overlap, positiveOutcome.length), coverage: ratio(overlap, conjunction.length) },
      sufficiency: { consistency: ratio(overlap, conjunction.length), coverage: ratio(overlap, positiveOutcome.length) } };
  };
  return { rule: 'membership-at-or-above-anchor', conjunction: '11', useRemainders: false,
    primary: calibrate(primary), sensitivity: calibrate(sensitivity) };
}

export function readQualitativeReplay() {
  const text = readFileSync(fixture, 'utf8');
  const blocks = [...text.matchAll(/^```qualitative-replay-v1\r?\n([\s\S]*?)\r?\n```$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one bundled fictional fixture.');
  const data = JSON.parse(blocks[0][1]);
  if (data.revision !== 'fictional-qualitative/1') throw new Error('Unexpected fictional source revision.');
  return { revision: data.revision, switching: switching(data.switching), normalization: normalization(data.normalization),
    interview: interview(data.interview), social: social(data.social), textRoutes: textRoutes(data.textRoutes),
    framing: framing(data.framing), coding: coding(data.coding), qca: qca(data.qca) };
}
