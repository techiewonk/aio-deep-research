import { createHash } from 'node:crypto';

const isId = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,23}$/u.test(value);
const isCoordinate = value => Number.isInteger(value) && Math.abs(value) <= 100;

// Build both exports from one ledger. This is an artificial ordering, not a
// trajectory estimator; branch labels are supplied by the fixture, not inferred.
export function reviewToyTrajectory({ runId, rootId, observations }) {
  if (!isId(runId) || !isId(rootId) || !Array.isArray(observations) ||
      observations.length < 2 || observations.length > 16) {
    throw new Error('Expected a synthetic run with 2–16 observations and valid run and root IDs.');
  }
  const ids = new Set();
  const positions = new Set();
  const rows = [];
  for (const observation of observations) {
    const { id, branchId, vector } = observation ?? {};
    if (!isId(id) || !isId(branchId) || ids.has(id) || !Array.isArray(vector) || vector.length !== 2 ||
        !isCoordinate(vector[0]) || !isCoordinate(vector[1]) || positions.has(vector[0])) {
      throw new Error('Expected unique observation IDs and first coordinates, valid branch IDs, and bounded integer vector pairs.');
    }
    ids.add(id);
    positions.add(vector[0]);
    rows.push({ id, branchId, vector: [vector[0], vector[1]] });
  }
  rows.sort((a, b) => a.vector[0] - b.vector[0]);
  if (rootId === rows.at(-1).id) rows.reverse();
  else if (rootId !== rows[0].id) throw new Error('The declared root must be one of the two endpoint observations.');

  const rootPosition = rows[0].vector[0];
  const extent = Math.abs(rows.at(-1).vector[0] - rootPosition);
  const run = {
    schemaVersion: 1,
    kind: 'synthetic-trajectory',
    runId,
    rootId,
    method: 'absolute-first-coordinate-offset-from-endpoint-v1',
    branchSource: 'declared-fixture-labels',
    extent,
    rows: rows.map(row => ({ ...row, offset: Math.abs(row.vector[0] - rootPosition) })),
  };
  const ledger = `${JSON.stringify(run, null, 2)}\n`;
  const digest = createHash('sha256').update(ledger, 'utf8').digest('hex');
  return { ledger, digest, svg: render(run, digest) };
}

function render({ runId, rootId, extent, rows }, digest) {
  const left = 300;
  const span = 276;
  const axis = 78 + rows.length * 24;
  const height = axis + 58;
  const marks = rows.map(({ id, branchId, offset }, i) => {
    const y = 78 + i * 24;
    const x = left + span * offset / extent;
    return `<text x="16" y="${y + 4}">${id}</text><text x="148" y="${y + 4}">${branchId}</text><circle cx="${x}" cy="${y}" r="5" data-observation-id="${id}" data-run-id="${runId}" data-branch-id="${branchId}" data-offset="${offset}"><title>${id}, branch ${branchId}: offset ${offset}</title></circle>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 ${height}" role="img" aria-labelledby="title desc" data-run-id="${runId}" data-root-id="${rootId}" data-ledger-sha256="${digest}">
<title id="title">Synthetic trajectory ordering</title>
<desc id="desc">Run ${runId}, rooted at ${rootId}. Dots show first-coordinate offset from the declared root. Branch labels were supplied, not inferred. See the companion ledger for exact values.</desc>
<rect width="600" height="${height}" fill="white"/>
<g fill="#171717" font-family="monospace" font-size="9">
<text x="16" y="24" font-size="17">Synthetic trajectory ordering</text>
<text x="16" y="44">Run ${runId} · Root ${rootId}</text>
<text x="16" y="62">Observation</text><text x="148" y="62">Declared branch</text>
${marks.join('\n')}
<path d="M${left} ${axis}h${span}" stroke="#777"/>
<g text-anchor="middle">
<text x="${left}" y="${axis + 15}">0</text><text x="${left + span}" y="${axis + 15}">${extent}</text>
<text x="${left + span / 2}" y="${axis + 34}">Offset from root (fixture units)</text>
</g></g></svg>\n`;
}
