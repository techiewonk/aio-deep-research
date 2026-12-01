import { createHash } from 'node:crypto';

const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const token = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/u.test(value) && value === value.trim();
const ref = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}@[1-9]\d{0,8}$/u.test(value) && value === value.trim();
const period = value => typeof value === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])$/u.test(value) && value.length === 7;
const unique = (values, valid) => Array.isArray(values) && values.length <= 64 &&
  values.every(valid) && new Set(values).size === values.length;

function reviewAggregate({ plan, sources, directions, results }) {
  requireThat(ref(plan) && unique(sources, ref) && unique(directions?.map(row => row.id), token) &&
    unique(results?.map(row => row.ref), ref) && directions.some(row => row.role === 'primary'), 'Invalid aggregate records.');
  for (const row of results) {
    requireThat(directions.some(direction => direction.id === row.direction) &&
      ['primary', 'sensitivity-only'].includes(row.role) && ['aligned', 'ambiguous', 'unreported'].includes(row.alignment) &&
      token(row.context) && Number.isFinite(row.estimate), 'Invalid aggregate result.');
  }
  const reviews = directions.map(direction => {
    const { id, role, from, to, inputRefs, population, overlap, compatibility, assumption } = direction;
    requireThat(['primary', 'exploratory'].includes(role) && token(from) && token(to) && from !== to &&
      Array.isArray(inputRefs) && inputRefs.length === 2 && inputRefs.every(value => value === null || ref(value)) &&
      (inputRefs[0] === null || inputRefs[0] !== inputRefs[1]) &&
      ['comparable', 'noncomparable', 'unreported'].includes(population) && ['known-none', 'overlapping', 'unknown'].includes(overlap) &&
      ['reported-compatible', 'reported-incompatible', 'unreported'].includes(compatibility) &&
      ['supported', 'invalid', 'unreported'].includes(assumption), 'Invalid direction declaration.');
    const missingInputs = inputRefs.flatMap((value, index) => sources.includes(value) ? [] : [{ role: index === 0 ? 'from' : 'to', ref: value }]);
    const rows = results.filter(row => row.direction === id);
    const primaryRefs = role === 'primary' ? rows.filter(row => row.role === 'primary' && row.alignment === 'aligned').map(row => row.ref) : [];
    const alignmentGaps = rows.filter(row => row.alignment !== 'aligned').map(row => ({ ref: row.ref, status: row.alignment }));
    const sensitivity = rows.filter(row => row.role === 'sensitivity-only');
    const signsByContext = new Map();
    for (const row of sensitivity.filter(row => row.alignment === 'aligned' && row.estimate !== 0)) {
      if (!signsByContext.has(row.context)) signsByContext.set(row.context, { positive: [], negative: [] });
      signsByContext.get(row.context)[row.estimate > 0 ? 'positive' : 'negative'].push(row.ref);
    }
    const opposingSensitivity = [...signsByContext].filter(([, signs]) => signs.positive.length && signs.negative.length)
      .map(([context, signs]) => ({ context, ...signs }));
    const evidenceGaps = [
      ...(missingInputs.length ? ['missing-direction-input'] : []),
      ...(population !== 'comparable' ? [`population-${population}`] : []),
      ...(overlap !== 'known-none' ? [`overlap-${overlap}`] : []),
      ...(compatibility !== 'reported-compatible' ? [`compatibility-${compatibility}`] : []),
      ...(assumption !== 'supported' ? [`assumption-${assumption}`] : []),
      ...(alignmentGaps.length ? ['alignment-unresolved'] : []),
      ...(opposingSensitivity.length ? ['opposing-sensitivity-estimates'] : []),
      ...(role === 'primary' && !primaryRefs.length ? ['no-aligned-primary-result'] : []),
    ];
    return { ...direction, missingInputs, evidenceGaps, primaryRefs, alignmentGaps, opposingSensitivity,
      sensitivityRefs: sensitivity.map(row => row.ref), exploratoryRefs: role === 'exploratory' ? rows.map(row => row.ref) : [],
      analysisFeasibility: missingInputs.length ? 'missing-inputs' : 'inputs-listed-analysis-not-run' };
  });
  const primary = reviews.filter(row => row.role === 'primary');
  const conditional = primary.some(row => row.evidenceGaps.length > 0);
  return { plan, sources, primaryDecisionFamily: primary.map(row => row.id), directions: reviews,
    readiness: conditional ? 'conditional' : 'metadata-reviewed', robustCausalWording: 'withheld',
    supportedClaimScope: 'descriptive-account-of-supplied-records-only' };
}

function reviewTrial({ protocol, plan, allocation, prespecifiedLooks, recordedLooks, followUp }) {
  requireThat(ref(protocol) && ref(plan) && ref(allocation?.ref) &&
    ['known-before-enrollment', 'not-reported', 'recorded-concealed'].includes(allocation.visibility) &&
    unique(prespecifiedLooks, token) && unique(recordedLooks?.map(row => row.id), token) &&
    recordedLooks.every(row => ref(row.ref)) && unique(followUp?.map(row => row.ref), ref), 'Invalid trial metadata.');
  const foreknowledge = allocation.visibility === 'known-before-enrollment';
  const looks = recordedLooks.map(row => ({ ...row, disposition: prespecifiedLooks.includes(row.id) ? 'prespecified' : 'exploratory' }));
  const followUpStatus = { censored: [], event: [], unclassified: [] };
  for (const row of followUp) {
    followUpStatus[['censored', 'event'].includes(row.code) ? row.code : 'unclassified'].push(row.ref);
  }
  const findings = [
    ...(foreknowledge ? ['allocation-foreknowledge'] : allocation.visibility === 'not-reported' ? ['allocation-not-reported'] : []),
    ...(looks.some(row => row.disposition === 'exploratory') ? ['unplanned-interim-look'] : []),
    ...(followUpStatus.unclassified.length ? ['unclassified-follow-up'] : []),
  ];
  return { protocol, plan, allocation, looks, followUpStatus, findings,
    interpretation: findings.length ? 'withhold-confirmatory-interpretation' : 'not-assessed-from-metadata' };
}

function reviewCrosswalk({ schedule, receipts, requirements }) {
  requireThat(ref(schedule) && unique(receipts?.map(row => row.ref), ref) && unique(requirements?.map(row => row.id), token),
    'Invalid requirements crosswalk.');
  for (const row of receipts) requireThat(period(row.period) && unique(row.covers, token), 'Invalid receipt coverage.');
  const byRef = new Map(receipts.map(row => [row.ref, row]));
  const obligations = requirements.map(({ id, lane, owner, authority, recordedDecision, periods, coverage, cites }) => {
    requireThat(token(owner) && token(authority) && token(coverage) && unique(periods, period) && unique(cites, ref) &&
      ['in-scope', 'out-of-scope'].includes(lane) && ['review-requested', 'not-recorded'].includes(recordedDecision) &&
      (lane === 'in-scope' ? periods.length > 0 : periods.length === 0 && cites.length === 0), 'Invalid obligation.');
    const record = { id, owner, authority, coverage, recordedDecision, actualAuthorityDisposition: 'open' };
    if (lane === 'out-of-scope') return { ...record, evidenceStatus: 'not-assessed', periods: [], unresolvedCitations: [] };
    const unresolvedCitations = cites.filter(cite => !byRef.has(cite));
    const byPeriod = periods.map(period => {
      const evidenceRefs = cites.filter(cite => {
        const receipt = byRef.get(cite);
        return receipt?.period === period && receipt.covers.includes(coverage);
      });
      return { period, status: evidenceRefs.length ? 'recorded' : 'missing', evidenceRefs };
    });
    return { ...record, periods: byPeriod, unresolvedCitations,
      evidenceStatus: byPeriod.some(row => row.status === 'missing') || unresolvedCitations.length ? 'gaps' : 'records-matched' };
  });
  return { schedule, receipts, obligations, attestation: 'not-assessed' };
}

// Consumes supplied fictional records only, never follows a revision reference or runs an analysis.
export function reviewProtocolRecords(input) {
  requireThat(input?.schemaVersion === 1, 'Expected protocol desk review v1.');
  return { aggregate: reviewAggregate(input.aggregate), trial: reviewTrial(input.trial), crosswalk: reviewCrosswalk(input.crosswalk),
    authorization: 'open' };
}

export function readDeskFixture(bytes) {
  requireThat(Buffer.isBuffer(bytes) && bytes.length <= 32 * 1024, 'Expected a local fixture of at most 32 KiB.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n');
  const blocks = [...text.matchAll(/^```json protocol-desk-review-v1\n([\s\S]*?)\n```$/gm)];
  requireThat(blocks.length === 1 && [...text.matchAll(/^```json protocol-desk-review-v1$/gm)].length === 1,
    'Expected exactly one protocol desk fixture block.');
  return { fixtureSha256: createHash('sha256').update(bytes).digest('hex'), records: JSON.parse(blocks[0][1]) };
}
