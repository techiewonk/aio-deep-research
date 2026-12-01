// Pure evaluators for the pinned synthetic bundle only. No I/O, authorization,
// or production handoff; callers must supply the fixture's bounded declarations.
function cite(fixture, id) {
  const record = fixture.evidence[id];
  if (!record) throw new Error(`Missing synthetic evidence: ${id}`);
  return { id, ...record };
}

export function shortlist(fixture, { ids = fixture.ideas.map(idea => idea.id), scenario } = {}) {
  const outcome = scenario === undefined ? null : fixture.accessOutcomes[scenario];
  if (scenario !== undefined && !outcome) throw new Error('Unknown synthetic access scenario');
  const rows = ids.map(id => {
    const idea = fixture.ideas.find(candidate => candidate.id === id);
    const support = Object.fromEntries(fixture.criteria.map(criterion => {
      const { score, evidence } = idea.support[criterion];
      const citation = cite(fixture, evidence);
      return [criterion, { score, rationale: citation.note, citation }];
    }));
    const score = Object.values(support).reduce((sum, criterion) => sum + criterion.score, 0);
    return { ...idea, support, score };
  }).sort((a, b) => b.score - a.score);
  const scoreLevels = [...new Set(rows.map(row => row.score))];
  const ranked = rows.map(row => ({ ...row, rank: scoreLevels.indexOf(row.score) + 1 }));
  const candidates = new Map();
  const deferrals = [];
  const rejections = [];
  let nextCheck = null;
  for (const row of ranked) {
    if (row.score < fixture.minimumScore) {
      const reason = `Score ${row.score} below screen threshold ${fixture.minimumScore}.`;
      rejections.push({ id: row.id, reason });
      deferrals.push({ id: row.id, status: 'deferred', reason });
      continue;
    }
    const prior = candidates.get(row.contribution);
    if (prior) {
      const reason = `Same contribution (${row.contribution}) as ${prior.id}; a second title adds no distinct question.`;
      prior.sources.push(row);
      prior.mergeReasons.push({ id: row.id, reason });
      deferrals.push({ id: row.id, status: 'deferred', reason });
      if (!outcome && row.rank === prior.rank && row.planningAssumption !== prior.sources[0].planningAssumption) {
        const { candidate, evidence, action } = fixture.accessCheck;
        if (candidate === prior.id) nextCheck = { candidate, action, citation: cite(fixture, evidence), status: 'proposed' };
      }
      continue;
    }
    const exactOutcome = outcome?.candidate === row.id ? outcome : null;
    const access = exactOutcome?.state ?? row.accessDeclaration;
    const evidence = exactOutcome?.evidence ?? row.accessEvidence;
    const dependency = row.dependency ? fixture.dependencies[row.dependency] : null;
    const implementation = dependency && {
      id: row.dependency, owner: dependency.owner, state: dependency.state,
      ready: dependency.owner !== null && dependency.state === 'cleared' && access === 'granted',
      action: dependency.action, status: 'proposed', citation: cite(fixture, dependency.evidence),
    };
    candidates.set(row.contribution, {
      id: row.id, goal: row.goal, rank: row.rank, access,
      accessCitation: evidence ? cite(fixture, evidence) : null,
      sources: [row], mergeReasons: [], implementation,
    });
  }
  const retained = [...candidates.values()];
  const recommendationOrder = [...retained].sort((a, b) => Number(b.access === 'granted') - Number(a.access === 'granted'));
  return {
    decisionOwner: fixture.decisionOwner, status: 'provisional', ranked, retained, rejections, deferrals, nextCheck,
    recommendationOrder: recommendationOrder.map(row => row.id),
    proposed: recommendationOrder.find(row => row.access === 'granted')?.id ?? null,
    diversityRationale: retained.length > 1
      ? `Retain ${retained.map(row => row.sources[0].contribution).join(' and ')} as distinct questions; one row per contribution.`
      : null,
  };
}

export function combination(fixture, ids) {
  const { components, lanes, scheduleEvidence, policy } = fixture.combination;
  const occupancy = new Map();
  for (const id of ids) {
    const { hour } = components.find(component => component.id === id);
    occupancy.set(hour, (occupancy.get(hour) ?? 0) + 1);
  }
  for (const [hour, count] of occupancy) {
    if (count > lanes) return { status: 'excluded', reason: `Hour ${hour}: ${count} reservations exceed the ${lanes}-lane cap.`, citation: cite(fixture, scheduleEvidence) };
  }
  if (policy.state === 'unverified' && policy.ids.every(id => ids.includes(id))) {
    const citation = cite(fixture, policy.evidence);
    return { status: 'conditional', reason: citation.note, citation };
  }
  return { status: 'feasible-under-declarations' };
}

export function pilot(fixture, mode, windowHours) {
  const { limitGiB, jobs, evidence } = fixture.pilot;
  let finish = 0;
  const events = [];
  for (const job of jobs) {
    const start = mode === 'parallel' ? 0 : finish;
    const end = start + job.hours;
    events.push([start, job.gib], [end, -job.gib]);
    finish = Math.max(finish, end);
  }
  // End a job before starting another at the same instant (half-open intervals).
  events.sort(([time, delta], [otherTime, otherDelta]) => time - otherTime || delta - otherDelta);
  let peakGiB = 0;
  let memory = 0;
  for (const [, delta] of events) peakGiB = Math.max(peakGiB, memory += delta);
  const blockers = [];
  if (peakGiB > limitGiB) blockers.push('peak-memory');
  if (finish > windowHours) blockers.push('deadline');
  return {
    status: blockers.length ? 'hold' : 'fits-under-declarations', peakGiB, limitGiB,
    finishHours: finish, windowHours, blockers, citation: cite(fixture, evidence),
  };
}
