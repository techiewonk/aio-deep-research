// Pure evaluations of fictional fixture records; no browser, participant, or approval checks.
export function reviewDialog({ opener, name, initial, contained, escapeCloses, restored, manualRetest, untested }) {
  return {
    name: name?.trim() ? 'pass' : 'missing-name',
    initialFocus: initial ? 'recorded-in-dialog' : 'missing-in-dialog-focus',
    containment: contained === true ? 'pass' : 'not-demonstrated',
    dismissal: escapeCloses === true ? 'pass' : 'not-demonstrated',
    restoration: opener && opener === restored ? 'pass' : 'wrong-restore-target',
    evidence: { automated: 'fixture-replay', manualRetest, untested },
  };
}

export function reviewSurvey({ baseline, proposal, stop, reversion, approval, retest }) {
  const planned = baseline.confirmedInFixture === true && Boolean(baseline.locator && baseline.cause &&
    proposal.item && proposal.revision && proposal.revision !== baseline.revision &&
    stop.metric && Number.isFinite(stop.limit) && reversion.revision &&
    reversion.revision === baseline.revision);
  const admitted = planned && approval?.kind === 'mock-approval' && approval.revision === proposal.revision &&
    Boolean(approval.locator);
  const result = admitted && retest?.revision === proposal.revision && retest.metric === stop.metric &&
    Boolean(retest.locator) && Number.isFinite(retest.value) ? retest : null;
  return {
    disposition: !admitted ? 'blocked' : !result ? 'mock-test-permitted' :
      result.value >= stop.limit ? 'stop-and-revert-in-fixture' : 'below-stop-limit-in-fixture',
    baseline, proposal, stop, reversion, approval: admitted ? approval : null, retest: result,
  };
}

export function rankChanges(weights, issues) {
  return issues.map(issue => ({ ...issue, score: weights.impact * issue.impact +
    weights.recurrence * issue.recurrence })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function traceChange(ranked, proposal, pilot) {
  const selected = ranked.find(issue => issue.feasible);
  if (!selected || proposal.issueId !== selected.id || !proposal.revision || !proposal.item ||
      pilot.revision !== proposal.revision || !pilot.locator || !pilot.check || !pilot.outcome) return null;
  return { issueId: selected.id, revision: proposal.revision, item: proposal.item,
    sourceLocators: [...selected.locators], pilot: { ...pilot } };
}

export function reviewRefresh({ build, frames: [ready, loading, complete] }) {
  const removedFocusedControl = ready.controls.includes(ready.focus) && !loading.controls.includes(ready.focus);
  return {
    build, elapsedMs: complete.atMs - ready.atMs,
    focus: removedFocusedControl && loading.focus !== ready.focus ? 'focused-control-removed' : 'no-loss-in-trace',
    completion: !complete.status ? 'no-status-in-trace' :
      complete.announcement === complete.status ? 'announcement-in-trace' : 'unannounced-completion',
  };
}

export function reviewLocale({ build, locale, dir, device, consent, date, untested }) {
  return { build, locale, dir, device,
    consent: consent.textWidthPx > consent.availablePx ? 'clipped-consent' : 'fits-in-model',
    date: date.expected !== date.observed ? 'wrong-date-format' : 'matches-fixture', untested };
}

export function reviewMotion({ build, progressStatus, reducedProgressStatus, reducedTransitionMs }) {
  return { build, status: progressStatus && reducedProgressStatus === progressStatus ? 'equivalent-status' : 'missing-equivalent-status',
    transition: reducedTransitionMs > 0 ? 'nonessential-motion-remains' : 'no-motion-in-model' };
}
