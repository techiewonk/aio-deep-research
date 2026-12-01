import { createHash } from 'node:crypto';

const fixtureSize = 2328;
const fixtureSha256 = '73813eec7770916c265f2c601ce4bc11bf2cb79ec9e50a6a075f5e4701d37cc4';
const day = 86_400_000;
const utcDay = (date) => Date.parse(`${date}T00:00:00Z`) / day;
const dateOf = (value) => new Date(value * day).toISOString().slice(0, 10);

function mapSchedule(tasks) {
  const byId = new Map();
  // The pinned fixture is ordered upstream-first. Dates are UTC calendar days.
  for (const { id, owner, deadline, forecast, source, needs, lagDays, slackDays } of tasks) {
    const predecessor = byId.get(needs);
    const plannedDeadline = utcDay(deadline);
    const forecastDay = predecessor
      ? Math.max(plannedDeadline, utcDay(predecessor.forecast) + lagDays)
      : utcDay(forecast ?? deadline);
    byId.set(id, {
      id, owner, deadline, forecast: dateOf(forecastDay),
      conflictDays: Math.max(0, forecastDay - plannedDeadline),
      ...(source && { source }),
      ...(predecessor && { needs, slackDays, path: [...(predecessor.path ?? [needs]), id] }),
    });
  }
  return [...byId.values()];
}

function compareDrafts(lab, sponsor) {
  const views = [lab, sponsor].map(({ milestones }) => new Map(milestones.map((m) => [m.id, m])));
  const discrepancies = [];
  for (const id of new Set(views.flatMap((view) => [...view.keys()]))) {
    const [left, right] = views.map((view) => view.get(id));
    for (const field of ['date', 'commitment']) {
      if (left?.[field] !== right?.[field]) {
        discrepancies.push({ id, field, lab: left?.[field] ?? null, sponsor: right?.[field] ?? null });
      }
    }
  }
  return { discrepancies, review: discrepancies.length ? 'hold-both' : 'aligned-for-review' };
}

function makeDrafts({ snapshot, pilot, draftImport, runs }, freeze) {
  const current = new Map([
    ['freeze', { date: freeze.forecast, commitment: 'firm' }],
    ['pilot', { date: pilot.date, commitment: pilot.commitment }],
  ]);
  const milestones = snapshot.milestones.map(({ id, date, commitment }) => {
    const revised = current.get(id);
    return {
      id, ...revised, previous: { date, commitment },
      dateChange: revised.date === date ? 'unchanged' : 'moved',
    };
  });
  const shared = () => ({
    state: 'unsent-draft', snapshot: snapshot.id,
    milestones: structuredClone(milestones),
    pilot: {
      id: 'pilot', disposition: 'failed', evidence: pilot.failedRun,
      dueAction: { ...pilot.action }, unresolved: pilot.uncertainty,
    },
  });
  const lab = shared();
  lab.pilot.restrictedDiagnostic = runs.find((run) => run.evidence === pilot.failedRun).restrictedDiagnostic;
  const sponsor = shared();
  const importedSponsor = {
    ...sponsor,
    milestones: sponsor.milestones.map((m) => m.id === draftImport.id
      ? { ...m, commitment: draftImport.commitment }
      : m),
  };
  const intake = { lab, sponsor: importedSponsor, ...compareDrafts(lab, importedSponsor) };
  return { intake, aligned: { lab, sponsor, ...compareDrafts(lab, sponsor) } };
}

// Accept only the documented synthetic record. No interface for actual drafts,
// commands, communications, or scheduling writes.
export function replayMilestoneBundle(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== fixtureSize ||
      createHash('sha256').update(bytes).digest('hex') !== fixtureSha256) {
    throw new Error('Synthetic fixture pin mismatch');
  }
  const input = JSON.parse(bytes.toString('utf8'));
  const schedule = mapSchedule(input.tasks);
  const drafts = makeDrafts(input, schedule.find((task) => task.id === 'freeze'));
  const { blocker, owner, replyBy, options } = input.recruitment;
  const recruitmentRequest = {
    state: 'private-unsent', blocker, owner, replyBy,
    question: 'Which option should we pursue, or should both stay on hold?',
    decision: 'pending', options: options.map((option) => ({ ...option, state: 'proposed' })),
  };
  const { decision, recordedOn, questionOwner, tiers } = input.instrumentChange;
  const notices = tiers.map(({ recipient, action, confirmAccess }, index) => ({
    order: index + 1, recipient, state: 'private-unsent', decision, recordedOn, action, questionOwner,
    access: confirmAccess ? 'confirmation-required' : 'no-additional-check-recorded',
  }));
  const slides = input.runs.map(({ evidence, checksPassed, observation }) => ({
    evidence,
    disposition: !checksPassed ? 'failed-run' : observation === 'no-difference' ? 'valid-null' : 'valid-result',
    interpretation: checksPassed ? observation : null,
  }));
  return {
    drafts, schedule, scheduleDecision: input.scheduleDecision,
    recruitmentRequest, notices,
    outline: [
      { title: 'Milestone context', snapshot: input.snapshot.id },
      { title: 'Valid comparison', ...slides[0] },
      { title: 'Pilot failure', ...slides[1] },
      { title: 'Decision for the lab', ...input.meetingDecision },
    ],
  };
}
