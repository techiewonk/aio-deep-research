import { createHash } from 'node:crypto';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const text = value => typeof value === 'string' && Boolean(value.trim()) && !/[\r\n]/u.test(value);
const requireValue = (condition, message) => { if (!condition) throw new Error(message); };
const regions = ['body', 'figure', 'graphical-abstract'];

// Local demonstration rules, not a real venue or reporting standard.
const rules = [
  ['trial', 'flow', ['body', 'figure'], 'Recheck the participant flow at its current location in the final body or numbered figure.'],
  ['trial', 'allocation', ['body'], 'Supply the final Methods passage describing allocation.'],
  ['trial', 'analysis-handling', ['body'], 'Ask the author to explain how missing observations were handled and locate the answer in final Methods.'],
  ['trial', 'early-stop', ['body'], 'Supply the stopping rules or a justified N/A with a final passage documenting a fixed window.'],
  ['trial', 'outcome-window', ['body'], 'Locate the measurement window in final body text, not just in the graphical abstract.'],
  ['observational', 'confounding', ['body'], 'Locate final prose identifying potential confounders and explaining how they were handled.'],
];
const ruleVersion = 'fictional-venue-reporting-v1';
const outlineVersion = 'fictional-conditional-outline-v1';
export const criteriaPin = hash([ruleVersion, rules]);

export function renderRevision({ design, window, pages }) {
  requireValue(['trial', 'observational'].includes(design), 'Unknown design');
  requireValue(['fixed', 'adaptive'].includes(window), 'Unknown window');
  requireValue(Array.isArray(pages) && pages.length > 0 && pages.length <= 16 && Array.from(pages).every(page =>
    Array.isArray(page) && page.length > 0 && page.length <= 64 && Array.from(page).every(row =>
      regions.includes(row?.region) && text(row?.quote) && row.quote.length <= 512)), 'Invalid rendered pages');
  return hash([design, window, pages.map(page => page.map(({ region, quote }) => [region, quote]))]);
}

function positions(render) {
  return render.pages.flatMap((page, p) => page.map(({ region, quote }, l) => ({
    revision: render.revision, page: p + 1, line: l + 1, region, quote,
  })));
}

function matches(rows, locator) {
  return rows.find(row => row.revision === locator?.revision && row.page === locator.page && row.line === locator.line &&
    row.region === locator.region && row.quote === locator.quote);
}

export const outlineRevision = (design, items) => hash(['reporting-outline-v1', design, items]);

const substantiveLocator = locator => locator && !/^\s*(?:#{1,6}\s+|\[TODO\])/iu.test(locator.quote);

export function reviewReporting({ rulePin, prior, final, priorChecklist, currentChecks = [], approvedOutline }) {
  requireValue(rulePin === criteriaPin, 'Reporting criteria pin mismatch');
  for (const render of [prior, final]) requireValue(render?.revision === renderRevision(render), 'Render revision mismatch');
  requireValue(prior.design === final.design, 'Design changed; start a new checklist');
  const applicable = rules.filter(([design]) => design === final.design);
  const ids = applicable.map(([, id]) => id);
  const priorRows = positions(prior);
  const finalRows = positions(final);
  const indexed = rows => {
    requireValue(Array.isArray(rows) && rows.length <= ids.length, 'Invalid checklist size');
    const result = new Map();
    for (const row of rows) {
      requireValue(ids.includes(row?.id) && !result.has(row.id), 'Unknown or duplicate reporting item');
      result.set(row.id, row);
    }
    return result;
  };
  const outlineItems = approvedOutline?.items ?? [];
  if (approvedOutline !== undefined) {
    requireValue(Array.isArray(outlineItems) && outlineItems.length <= ids.length &&
      Array.from(outlineItems).every(id => ids.includes(id)) && new Set(outlineItems).size === outlineItems.length,
    'Unknown or duplicate outline item');
    const revision = outlineRevision(final.design, outlineItems);
    requireValue(approvedOutline?.revision === revision && approvedOutline?.decision?.revision === revision &&
      approvedOutline.decision.status === 'approved' && text(approvedOutline.decision.reviewer), 'Invalid outline approval');
  }
  requireValue(priorChecklist?.revision === prior.revision && priorChecklist.rulePin === rulePin &&
    Array.isArray(priorChecklist.countersigners) && priorChecklist.countersigners.length === 2 &&
    Array.from(priorChecklist.countersigners).every(text) && new Set(priorChecklist.countersigners).size === 2,
  'Expected a prior revision-bound fixture countersignature');
  const old = indexed(priorChecklist.items);
  const current = indexed(currentChecks);
  const items = applicable.map(([, id, allowedRegions, closureCheck]) => {
    const priorCheck = old.get(id);
    const priorLocator = priorCheck ? matches(priorRows, priorCheck.locator) : null;
    requireValue(!priorCheck || (priorLocator && allowedRegions.includes(priorLocator.region)), `${id}: invalid prior evidence`);
    const base = { id, criteriaPin, allowedRegions: [...allowedRegions], closureCheck, priorLocator,
      locator: null, candidate: null, state: 'open', status: 'unreported',
      reason: outlineItems.includes(id) ? 'outline-placeholder-only' : 'no-final-evidence' };
    if (outlineItems.includes(id)) base.status = 'pending';
    const check = current.get(id);
    if (check) {
      requireValue(['evidence', 'not-applicable'].includes(check.kind), `${id}: unknown check kind`);
      const locator = matches(finalRows, check.locator);
      if (check.kind === 'not-applicable') {
        const eligible = id === 'early-stop' && final.window === 'fixed';
        if (eligible && text(check.rationale) && locator?.region === 'body' && substantiveLocator(locator)) {
          return { ...base, state: 'resolved', status: 'inapplicable', reason: 'fixed-window-rationale-recorded', rationale: check.rationale, locator };
        }
        return { ...base, status: 'pending', reason: 'unsupported-na', candidate: locator ?? null };
      }
      if (!substantiveLocator(locator)) {
        return { ...base, reason: 'invalid-or-nonsubstantive-locator' };
      }
      if (!allowedRegions.includes(locator.region)) {
        return { ...base, status: 'pending', reason: 'venue-location-not-allowed', candidate: locator };
      }
      return { ...base, state: 'resolved', status: 'reported', reason: 'current-evidence-recorded', locator };
    }
    if (!priorLocator) return base;
    const sameText = finalRows.filter(({ quote, region }) => quote === priorLocator.quote && region === priorLocator.region);
    if (sameText.length === 0) return { ...base, reason: 'prior-passage-absent' };
    if (sameText.length > 1) return { ...base, status: 'pending', reason: 'ambiguous-current-location' };
    const [candidate] = sameText;
    const moved = candidate.page !== priorLocator.page || candidate.line !== priorLocator.line;
    return { ...base, status: 'pending', candidate, reason: moved ? 'locator-moved-recheck' : 'revision-recheck' };
  });
  return { ruleVersion, criteriaPin, priorRevision: prior.revision, finalRevision: final.revision,
    status: items.some(({ state }) => state === 'open') ? 'open' : 'resolved', items };
}

export function reviewOutline({ objective, comparator, recruitment }) {
  requireValue(['descriptive', 'causal'].includes(objective), 'Unknown outline objective');
  // Entries are reviewer-extracted outline slots, not claims inferred from prose.
  const slots = [comparator?.mention, comparator?.group, comparator?.selection, recruitment?.population, recruitment?.approach];
  requireValue(slots.every(value => value === undefined || text(value)), 'Invalid outline slot');
  const identification = objective === 'descriptive' ? ['inapplicable', 'The objective does not estimate a causal contrast.']
    : !comparator?.mention ? ['absent', 'Name the comparator and specify how it is selected.']
    : !comparator.group || !comparator.selection ? ['partial', 'Specify the comparator group and how it is selected.']
    : ['specified', 'Comparator group and selection are specified; identification validity is not assessed.'];
  const recruitmentStatus = recruitment?.population && recruitment?.approach ? 'specified'
    : recruitment?.population || recruitment?.approach ? 'partial' : 'absent';
  return { rubricVersion: outlineVersion, revision: hash([objective, slots]), findings: [
    { id: 'identification', status: identification[0], nextCheck: identification[1] },
    { id: 'recruitment', status: recruitmentStatus, nextCheck: 'Locate the eligible population and recruitment approach in the outline.' },
  ] };
}
