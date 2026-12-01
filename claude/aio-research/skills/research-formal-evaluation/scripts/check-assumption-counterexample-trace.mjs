import { pathToFileURL } from 'node:url';

const fixture = {
  id: 'doubling-bound/v1',
  domain: [-2, -1, 0, 1, 2],
  assumedInputs: [0, 1, 2],
};

export function checkAssumptionCounterexampleTrace() {
  const rows = fixture.domain.map(x => ({
    x,
    A: x >= 0,
    I: 2 * x >= x,
    F: 2 * x + 1 >= x,
    U: x * x >= 0,
  }));
  const guardInputs = rows.filter(row => row.A).map(row => row.x);
  const assumedRows = rows.filter(row => fixture.assumedInputs.includes(row.x));
  const guardedRows = rows.filter(row => row.A);
  const witness = rows.find(({ A, I, F }) => !A && !I && !F);
  const failure = key => rows.filter(row => !row[key]).map(row => row.x);
  const dependent = [
    { id: 'I', dependsOn: ['A'], prior: '2x >= x for every x in D.',
      qualified: 'For x in D with x >= 0, 2x >= x.',
      confidence: '2x - x = x, which is nonnegative under A; an admitted x = -2 invalidates the unguarded step.',
      evidenceNeeded: 'Verify the nonnegative-input guarantee or derive a replacement bound over every admitted input.' },
    { id: 'F', dependsOn: ['I'], prior: '2x + 1 >= x for every x in D.',
      qualified: 'For x in D with x >= 0, 2x + 1 >= x.',
      confidence: 'Adding 1 to the guarded lower bound preserves it; at x = -2 the offset is too small to restore the unguarded bound.',
      evidenceNeeded: 'Verify the revised intermediate bound covers every admitted input and recheck the final inequality, including negative inputs.' },
  ];
  const independent = domain => ({
    id: 'U', dependsOn: [], claim: 'x^2 >= 0 for every x in D.',
    status: domain.every(row => row.U) ? 'supported' : 'reopened',
    confidence: 'A square is nonnegative without the sign premise.', evidenceNeeded: [],
  });
  const premise = {
    id: 'A', claim: 'Every input in D is nonnegative.',
    before: assumedRows.every(row => row.A) ? 'assumed' : 'failed',
    after: rows.every(row => row.A) ? 'holds-on-D' : 'failed', failures: failure('A'),
  };
  const open = new Set(premise.after === 'failed' ? [premise.id] : []);
  const claims = dependent.map(({ id, dependsOn, prior, qualified, confidence, evidenceNeeded }) => {
    const reopenedBy = dependsOn.filter(parent => open.has(parent));
    const failures = failure(id);
    if (reopenedBy.length || failures.length) open.add(id);
    return {
      id, dependsOn,
      before: { claim: prior, status: 'provisional', confidence: 'Only assumed inputs checked.' },
      after: {
        status: open.has(id) ? 'reopened' : 'holds-on-D', reopenedBy, failures,
        qualified: { claim: qualified, inputs: [...guardInputs],
          status: guardedRows.length > 0 && guardedRows.every(row => row[id]) ? 'checked-on-guarded-inputs' : 'not-supported',
          confidence },
        evidenceNeeded: open.has(id) ? [evidenceNeeded] : [],
      },
    };
  });
  return {
    fixture: { id: fixture.id, domain: [...fixture.domain], assumedInputs: [...fixture.assumedInputs] },
    rows, witness, premise, claims,
    unrelated: { before: independent(assumedRows), after: independent(rows) },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(checkAssumptionCounterexampleTrace(), null, 2));
}
