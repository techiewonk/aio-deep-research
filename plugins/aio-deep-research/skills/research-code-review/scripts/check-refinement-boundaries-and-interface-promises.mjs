import { isDeepStrictEqual } from 'node:util';

// Evaluate supplied, scoped review records; this helper does not discover evidence.
export function reviewRefinements({ scope, proposals }) {
  return proposals.map(({ id, goalFit, reason, alternatives, materialIssue, scanCount,
    pins, consumers, checks }) => {
    const simpler = ['omit', 'canonical', 'platform'].find(key => alternatives[key]?.viable && alternatives[key].why);
    const invariants = checks.map(({ id, expected, observed }) => ({
      id,
      status: !observed || observed.scope !== scope || !Object.hasOwn(observed, 'value')
        ? 'not-run' : isDeepStrictEqual(expected, observed.value) ? 'preserved' : 'failed',
    }));
    const knownConsumers = [...new Set(consumers.flatMap(pin => pin.ids))];
    const oldImporters = [...new Set(consumers.flatMap(pin => pin.oldImporters))];
    const coveredPins = pins.length === 2 && new Set(pins).size === 2 && pins.every(pin =>
      consumers.some(inventory => inventory.pin === pin && inventory.inspected));
    const knownChecks = knownConsumers.every(id => checks.some(check =>
      check.consumer === id && invariants.find(result => result.id === check.id)?.status === 'preserved'));
    const referencePassed = checks.some(check => check.reference &&
      invariants.find(result => result.id === check.id)?.status === 'preserved');
    const blockers = [];
    if (!reason || !simpler) blockers.push('missing-rationale-or-simpler-option');
    if (!coveredPins) blockers.push('inventory-incomplete');
    if (oldImporters.length) blockers.push('old-importer-remains');
    if (!referencePassed || !knownChecks || invariants.some(({ status }) => status !== 'preserved')) {
      blockers.push('original-checks-unfinished');
    }
    return {
      id, goalFit, reason, simpler, simplerReason: simpler ? alternatives[simpler].why : undefined, materialIssue,
      priority: materialIssue ? 'material' : 'optional',
      knownConsumers, oldImporters, invariants, blockers,
      status: blockers.length ? 'open' : 'fixture-checks-preserved',
      ...(scanCount === undefined ? {} : { scanCount, runtime: 'unmeasured' }),
    };
  }).sort((a, b) => Number(Boolean(b.materialIssue)) - Number(Boolean(a.materialIssue)));
}

export function reviewBoundaries({ rules, edges, ownership }) {
  const imports = edges.map(({ from, to, location, ruleId, kind }) => {
    const rule = rules.find(rule => rule.id === ruleId && rule.accepted && rule.from === from);
    const allow = rule?.allow?.includes(to);
    const deny = rule?.deny?.includes(to);
    const classified = kind === 'static' && Boolean(allow) !== Boolean(deny);
    return {
      from, to, location,
      status: !classified ? 'unknown' : deny ? 'prohibited' : 'allowed',
      ...(classified ? { rule: { id: rule.id, location: rule.location, text: rule.text } } : {}),
    };
  });
  const owners = ownership.map(({ ruleId, entries, sample }) => {
    const rule = rules.find(rule => rule.id === ruleId && rule.accepted && rule.maxOwners === 1);
    const competing = rule && new Set(entries.map(({ owner }) => owner)).size > rule.maxOwners;
    const observed = sample && entries.filter(entry => Object.hasOwn(sample.outputs, entry.owner));
    const diverges = observed?.length > 1 && observed.some(entry =>
      !isDeepStrictEqual(sample.outputs[entry.owner], sample.outputs[observed[0].owner]));
    return {
      entries, sample,
      status: !competing ? 'unknown' : diverges ? 'demonstrated-inconsistency' : 'ownership-violation',
      ...(rule ? { rule: { id: rule.id, location: rule.location, text: rule.text } } : {}),
    };
  });
  const findings = [
    ...owners.filter(result => result.status === 'demonstrated-inconsistency'),
    ...imports.filter(result => result.status === 'prohibited'),
    ...owners.filter(result => result.status === 'ownership-violation'),
    ...[...imports, ...owners].filter(result => result.status === 'unknown'),
  ];
  return { imports, findings, staticGate: imports.some(edge => edge.status === 'prohibited') ? 'failed'
    : imports.some(edge => edge.status === 'unknown') ? 'incomplete' : 'passed' };
}

export function reviewPromises({ before, after, clients, inventoryComplete }) {
  const pin = ({ revision, location }) => ({ revision, location });
  if (!before.revision || !after.revision || !before.location || !after.location) {
    return { status: 'unknown', changes: [], unknownClients: true };
  }
  const changes = Object.entries(before.fields).flatMap(([field, old]) => {
    const next = Object.hasOwn(after.fields, field) ? after.fields[field] : undefined;
    const kinds = [];
    if (old.required && !next?.required) kinds.push(next ? 'required-guarantee-lost' : 'required-field-removed');
    if (next && ['unit', 'meaning', 'default', 'type'].some(key => !isDeepStrictEqual(old[key], next[key]))) {
      kinds.push('semantic-break');
    }
    return kinds.map(kind => ({ field, kind,
      before: { ...pin(before), location: old.location ?? before.location },
      after: { ...pin(after), location: next?.location ?? after.location },
      affected: clients.filter(client => client.fields.includes(field)).map(client => client.location),
    }));
  });
  return { status: changes.length ? 'breaking' : 'no-checked-break', changes,
    unknownClients: inventoryComplete !== true };
}
