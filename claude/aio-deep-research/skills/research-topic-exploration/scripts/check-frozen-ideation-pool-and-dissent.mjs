import { createHash } from 'node:crypto';

// Roles are local to this record. None can authorize implementation.
const actions = {
  contributor: ['seed', 'option', 'dissent'],
  facilitator: ['freeze'],
  reviewer: ['assess', 'dissent'],
  'scope-owner': ['veto'],
  recorder: ['hold'],
};
const moves = ['baseline', 'recombine', 'reframe', 'restate', 'invert-constraint'];
const categories = ['intervention', 'measurement', 'transfer'];
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 300;
const fields = (value, names) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
const bounded = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const score = value => Number.isInteger(value) && value >= 0 && value <= 3;
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

// Hash the ordered generation events (including all candidate content, not just IDs).
// Field order is intentionally part of this local JSON serialization contract.
export const poolDigest = events => createHash('sha256').update(JSON.stringify(events)).digest('hex');

export function checkFrozenIdeationPool(record) {
  requireThat(fields(record, ['actors', 'events']) && bounded(record.actors, 1, 8) &&
    bounded(record.events, 3, 40), 'Expected a bounded ideation record');
  const actors = new Map();
  for (const actor of record.actors) {
    requireThat(fields(actor, ['id', 'role']) && id(actor.id) && Object.hasOwn(actions, actor.role) &&
      !actors.has(actor.id), 'Invalid or repeated actor');
    actors.set(actor.id, actor.role);
  }
  const seeds = new Map(), options = new Map(), mechanisms = new Map(), duplicates = new Map();
  const assessments = new Map(), vetoes = new Map(), dissent = [];
  let frozen, held;
  for (const [index, event] of record.events.entries()) {
    const { kind, actor, ...data } = event ?? {};
    const role = actors.get(actor);
    requireThat(role && actions[role].includes(kind), 'Actor not authorized for this event');
    requireThat(!held, 'The held direction must end the record');
    if (kind === 'seed' || kind === 'option' || kind === 'freeze') {
      requireThat(!frozen, 'Generation is closed after freeze');
    } else {
      requireThat(frozen, 'Review must follow the pool freeze');
      requireThat(options.has(data.option), 'Event refers to an option outside the frozen pool');
    }
    if (kind === 'seed') {
      requireThat(fields(data, ['id', 'idea', 'field']) && id(data.id) && text(data.idea) && id(data.field) &&
        !seeds.has(data.id), 'Invalid or repeated seed');
      seeds.set(data.id, event);
    } else if (kind === 'option') {
      const { id: optionId, label, category, mechanism, lineage, round, observable, inversion } = data;
      requireThat(fields(data, ['id', 'label', 'category', 'mechanism', 'lineage', 'round', 'observable']) ||
        fields(data, ['id', 'label', 'category', 'mechanism', 'lineage', 'round', 'observable', 'inversion']), 'Invalid option fields');
      requireThat(id(optionId) && !options.has(optionId) && text(label) && categories.includes(category) &&
        bounded(mechanism, 2, 2) && mechanism.every(id) && [1, 2].includes(round), 'Invalid option identity');
      requireThat(fields(lineage, ['move', 'inputs']) && moves.includes(lineage.move) &&
        bounded(lineage.inputs, 1, 4) && new Set(lineage.inputs).size === lineage.inputs.length &&
        lineage.inputs.every(input => seeds.has(input)), 'Unresolved or repeated lineage input');
      if (lineage.move === 'recombine') {
        requireThat(new Set(lineage.inputs.map(input => seeds.get(input).field)).size >= 2,
          'Recombination needs inputs from different declared fields');
      }
      requireThat(lineage.move === 'invert-constraint' ? fields(inversion, ['assumption', 'replacement']) &&
        text(inversion.assumption) && text(inversion.replacement) && inversion.assumption !== inversion.replacement :
        !Object.hasOwn(data, 'inversion'), 'Record the changed assumption on the inversion only');
      requireThat(observable === null || fields(observable, ['measure', 'comparison', 'prediction']) &&
        Object.values(observable).every(text), 'Record a complete detection plan or null');
      const key = JSON.stringify(mechanism);
      if (mechanisms.has(key)) duplicates.set(optionId, mechanisms.get(key));
      else mechanisms.set(key, optionId);
      options.set(optionId, event);
    } else if (kind === 'freeze') {
      requireThat(fields(data, ['sha256']) && options.size >= 3 &&
        data.sha256 === poolDigest(record.events.slice(0, index)), 'Freeze does not match the ordered generation record');
      frozen = { sha256: data.sha256, index };
    } else if (kind === 'assess') {
      const { option, reason, noveltyEstimate, fit, outcome } = data;
      requireThat(fields(data, ['option', 'reason', 'noveltyEstimate', 'fit', 'outcome']) && text(reason) &&
        !assessments.has(option), 'Missing, repeated or invalid assessment');
      const expected = duplicates.has(option) ? 'duplicate' : options.get(option).observable === null ? 'untestable' : 'eligible';
      requireThat(outcome === expected && (expected === 'duplicate' ? noveltyEstimate === null && fit === null :
        score(noveltyEstimate) && score(fit)), 'Separate duplicate identity and testability from the recorded scores');
      assessments.set(option, event);
    } else if (kind === 'veto' || kind === 'dissent') {
      requireThat(fields(data, ['option', 'reason']) && text(data.reason), 'Review objection requires a reason');
      if (kind === 'veto') {
        requireThat(!vetoes.has(data.option), 'Repeated veto');
        vetoes.set(data.option, event);
      } else {
        dissent.push({ ...event, state: 'unresolved' });
      }
    } else if (kind === 'hold') {
      requireThat(fields(data, ['option', 'reason']) && text(data.reason) && assessments.size === options.size &&
        assessments.get(data.option)?.outcome === 'eligible' && !vetoes.has(data.option),
      'Hold requires full review and an eligible non-vetoed direction');
      held = { ...event, inputs: options.get(data.option).lineage.inputs.map(input => ({ ...seeds.get(input) })),
        state: 'held-not-authorized' };
    }
  }
  requireThat(held, 'Record must end with a held direction, not an implementation action');
  return structuredClone({
    frozen, options: [...options.values()], duplicates: Object.fromEntries(duplicates),
    assessments: [...assessments.values()], vetoes: [...vetoes.values()], dissent, held,
    actors: record.actors.map(actor => ({ ...actor, allowedEvents: actions[actor.role] })),
    novelty: 'not-evaluated', pilot: 'not-scheduled',
  });
}
