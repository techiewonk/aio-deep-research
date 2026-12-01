// Offline transformations of reviewer annotations, not semantic extraction.
function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}

const text = value => typeof value === 'string' && value.trim().length > 0;

function index(rows, key) {
  const entries = new Map();
  for (const row of rows) {
    const id = row[key];
    requireThat(text(id) && !entries.has(id), `missing or duplicate ${key}`);
    entries.set(id, row);
  }
  return entries;
}

function localCitations(sources) {
  const records = index(sources, 'sourceId');
  for (const record of sources) {
    requireThat(text(record.revision) && text(record.locator) && text(record.passage), 'incomplete source');
  }
  return refs => {
    requireThat(Array.isArray(refs) && refs.length > 0, 'source references required');
    return refs.map(({ sourceId, quote }) => {
      const record = records.get(sourceId);
      requireThat(record && text(quote) && record.passage.includes(quote), 'quote not found in local passage');
      return { sourceId, revision: record.revision, locator: record.locator, quote };
    });
  };
}

const directions = {
  'part-of': 'subject-to-object',
  association: 'undirected',
  causes: 'subject-to-object',
};

export function reviewRelations({ sources, entities, aliases, relations }) {
  const cite = localCitations(sources);
  const entityIndex = index(entities, 'id');
  function pair(subject, object) {
    requireThat(subject !== object && entityIndex.has(subject) && entityIndex.has(object), 'invalid entity pair');
  }
  const reviewedEntities = entities.map(({ id, label, kind, refs }) => {
    requireThat(text(label) && text(kind), 'entity label and kind required');
    return { id, label, kind, citations: cite(refs) };
  });
  const aliasHistory = [...index(aliases, 'id').values()].map(({ id, subject, object, revisions }) => {
    pair(subject, object);
    requireThat(revisions.length > 0, 'alias revision history required');
    const history = revisions.map(({ status, reason, refs }, i) => {
      requireThat(['proposed', 'rejected', 'unresolved'].includes(status) && text(reason), 'invalid alias annotation');
      return { revision: i + 1, status, reason, citations: cite(refs) };
    });
    return { id, subject, object, status: history.at(-1).status, history };
  });
  const review = [...index(relations, 'id').values()].map(relation => {
    const { id, subject, object, type, scope, decision, reason, reports } = relation;
    pair(subject, object);
    requireThat(Object.hasOwn(directions, type) && text(scope) && text(reason), 'invalid relation annotation');
    requireThat(['approved', 'unresolved', 'rejected'].includes(decision), 'invalid relation decision');
    const groups = new Map();
    requireThat(reports.length > 0, 'located evidence required');
    const evidence = [...index(reports, 'id').values()].map(({ id, target, stance, cohort, refs }) => {
      const link = target === 'link';
      requireThat(link || target?.endpointId === subject || target?.endpointId === object, 'invalid evidence target');
      requireThat(['supports', 'ambiguous', 'rejects'].includes(stance), 'invalid evidence stance');
      requireThat(cohort == null || text(cohort), 'invalid cohort label');
      const directness = link ? 'direct' : 'indirect';
      if (directness === 'direct' && cohort != null) {
        if (!groups.has(cohort)) groups.set(cohort, []);
        groups.get(cohort).push(id);
      }
      return { id, target, stance, directness, cohort: cohort ?? null, citations: cite(refs) };
    });
    // Direct means the report addresses the link, not that it supports the proposed relation type.
    const canAssert = decision === 'approved' && type !== 'causes'
      && evidence.some(row => row.directness === 'direct' && row.stance === 'supports')
      && !evidence.some(row => row.directness === 'direct' && row.stance === 'rejects');
    return {
      id, subject, object, type, direction: directions[type], scope, decision, reason,
      status: canAssert ? 'reviewed' : decision === 'rejected' ? 'rejected' : 'unresolved',
      evidence,
      cohortGroups: [...groups].map(([cohort, reportIds]) => ({ cohort, reportIds, dependent: reportIds.length > 1 })),
    };
  });
  return { entities: reviewedEntities, aliasHistory, review, asserted: review.filter(row => row.status === 'reviewed') };
}

function isoDate(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

// Narrow propositional truth table: one conditional, one atomic premise, one atomic conclusion.
export function reconstructArgument({ sources, reading, objection, reply, counterexample, specialistChecks, logic }) {
  const cite = localCitations(sources);
  const { antecedent, consequent, premise, conclusion } = logic;
  requireThat(text(antecedent) && text(consequent) && antecedent !== consequent, 'two distinct atoms required');
  const atoms = [antecedent, consequent];
  requireThat(atoms.includes(premise) && atoms.includes(conclusion), 'unknown atom');
  for (const note of [reading, objection, reply, counterexample]) requireThat(text(note.text), 'annotation text required');
  requireThat(text(reading.scope), 'interpretive scope required');
  const valuations = [false, true].flatMap(a => [false, true].map(b => ({ [antecedent]: a, [consequent]: b })));
  const countermodel = valuations.find(row => (!row[antecedent] || row[consequent]) && row[premise] && !row[conclusion]) ?? null;
  return {
    formalization: { antecedent, consequent, premise, conclusion },
    entailment: { status: countermodel ? 'not-entailed' : 'entailed', countermodel },
    soundness: 'not-established',
    inferredPremise: { text: reading.text, scope: reading.scope, status: 'contested-reconstruction', citations: cite(reading.refs) },
    objection: { text: objection.text, status: 'interpretive-objection' },
    reply: { text: reply.text, status: 'proposed-reply' },
    counterexample: { text: counterexample.text, status: 'hypothetical' },
    specialistChecks: specialistChecks.map(({ date, scope, query, result, refs }) => {
      requireThat(isoDate(date) && [scope, query, result].every(text), 'dated scoped specialist check required');
      return { date, scope, query, result, citations: cite(refs), status: 'synthetic-check-record' };
    }),
    externalVerification: 'open',
  };
}
