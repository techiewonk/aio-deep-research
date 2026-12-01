import { checkFrozenIdeationPool, poolDigest } from './check-frozen-ideation-pool-and-dissent.mjs';

// Pin the full first-party teaching replay, not just its generation phase. This
// also binds assessments, the veto, unresolved dissent and the discussion hold.
const pinnedReplay = '5e9b36f2b5d22475e314c2ac6dfa6695c0285056e88c69a4862d888c066619fe';
const choiceFields = ['kind', 'replaySha256', 'optionId', 'optionSha256', 'reason'];

export function checkSelectedPilotDirectionTrace(pool, choice) {
  const review = checkFrozenIdeationPool(pool);
  const replaySha256 = poolDigest(pool);
  if (replaySha256 !== pinnedReplay) throw new Error('Pool history does not match the pinned teaching replay');

  if (!choice || typeof choice !== 'object' || Array.isArray(choice) ||
      Object.keys(choice).length !== choiceFields.length || !choiceFields.every(key => Object.hasOwn(choice, key)) ||
      choice.kind !== 'toy-pilot-choice' || typeof choice.reason !== 'string' || !choice.reason.trim() || choice.reason.length > 300) {
    throw new Error('A separate, bounded toy pilot choice is required');
  }
  if (choice.replaySha256 !== replaySha256) throw new Error('Choice must link to the exact pinned replay');

  const variant = review.options.find(option => option.id === choice.optionId);
  if (!variant || review.assessments.find(row => row.option === variant.id)?.outcome !== 'eligible' ||
      review.vetoes.some(row => row.option === variant.id)) {
    throw new Error('Choice must name an eligible, non-vetoed variant from the frozen pool');
  }
  if (choice.optionSha256 !== poolDigest(variant)) throw new Error('Choice must link to the exact frozen variant');
  const seeds = new Map(pool.events.slice(0, review.frozen.index).filter(row => row.kind === 'seed').map(row => [row.id, row]));

  return structuredClone({
    replaySha256,
    history: pool,
    review,
    selection: { declaration: choice, variant, inputs: variant.lineage.inputs.map(id => seeds.get(id)), state: 'selected-in-toy-record-only' },
    authorization: 'none',
    pilot: 'not-scheduled',
  });
}
