import { createReadStream } from 'node:fs';

const asset = new URL('../assets/fractional-factorial-alias-map.md', import.meta.url);
const byteLimit = 8192;
const factorIds = ['A', 'B', 'C', 'D'];
const terms = ['I', 'A', 'B', 'C', 'D', 'AB', 'AC', 'AD', 'BC', 'BD', 'CD',
  'ABC', 'ABD', 'ACD', 'BCD', 'ABCD'];

function requireCondition(ok, message) {
  if (!ok) throw new Error(message);
}

async function readFixture() {
  const chunks = [];
  for await (const chunk of createReadStream(asset, { end: byteLimit })) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  requireCondition(bytes.length <= byteLimit, 'Fixture exceeds 8192 bytes');
  const markdown = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n');
  const records = [...markdown.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  requireCondition(records.length === 1, 'Expected exactly one JSON fixture');
  return JSON.parse(records[0][1]);
}

function check(design) {
  const { fixture, boundaries, fraction, factors, blocks, runs, request } = design;
  requireCondition(fixture === 'synthetic-four-factor-fraction-v1' &&
    fraction.generator === 'D = ABC' && fraction.definingRelation === 'I = ABCD' &&
    boundaries.maxRuns === 8 && boundaries.augmentationAllowed === false &&
    boundaries.randomizationScope === 'within-declared-blocks-only' &&
    boundaries.executionAuthorized === false, 'Unsupported fixture or design boundary');
  requireCondition(factors.length === 4 && factors.every(({ id, type, levels }, i) =>
    id === factorIds[i] && type === 'two-level' && levels.length === 2 &&
    levels[0] === -1 && levels[1] === 1), 'Expected four signed two-level factors');
  requireCondition(runs.length === boundaries.maxRuns && new Set(runs.map(run => run.id)).size === 8 &&
    runs.every(({ levels }) => Object.keys(levels).length === 4 &&
      factors.every(({ id, levels: allowed }) => allowed.includes(levels[id])) &&
      levels.D === levels.A * levels.B * levels.C) &&
    new Set(runs.map(({ levels }) => factorIds.map(id => levels[id]).join(','))).size === 8,
  'Expected eight unique runs from the positive half-fraction');

  const columns = new Map(terms.map(term => [term, runs.map(({ levels }) =>
    term === 'I' ? 1 : [...term].reduce((sign, id) => sign * levels[id], 1))]));
  requireCondition(blocks.length === 2 && blocks.map(({ id }) => id).join(',') === 'B1,B2' &&
    blocks.every(({ id, contrast, runIds }, i) => {
      const members = runs.filter(run => run.block === id);
      return contrast === 2 * i - 1 && members.length === 4 && runIds.length === members.length &&
        members.every(({ id: runId }) => runIds.includes(runId)) &&
        runs.every((run, j) => (run.block === id) === (columns.get('AC')[j] === contrast));
    }), 'Declared blocks must partition all runs by AC');

  const groups = new Map();
  for (const [term, column] of columns) {
    const signature = column.join(',');
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push(term);
  }
  const aliasClasses = [...groups.values()];
  requireCondition(request.effect === 'AB' && request.separateEstimateRequired === true,
    'This check only handles a request for a separate AB estimate');
  const aliasedWith = groups.get(columns.get(request.effect).join(',')).filter(term => term !== request.effect);
  requireCondition(aliasedWith.length === 1 && aliasedWith[0] === 'CD', 'Expected identical AB and CD columns');

  return {
    design,
    aliasClasses,
    blockAliases: groups.get(columns.get('AC').join(',')),
    decision: {
      effect: request.effect,
      status: 'not-separately-estimable',
      aliasedWith,
      separateEstimate: null,
      covered: false,
    },
  };
}

try {
  requireCondition(process.argv.length === 2, 'This checker accepts no arguments');
  console.log(JSON.stringify(check(await readFixture()), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
