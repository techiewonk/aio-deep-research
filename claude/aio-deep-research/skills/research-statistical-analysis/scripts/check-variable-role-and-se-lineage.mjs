import { closeSync, openSync, fstatSync, readSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const maxBytes = 16_384;
const tag = 'variable-role-and-se-lineage-v1';
const revision = /^[a-z0-9_-]+@[1-9][0-9]*$/i;
const locator = /^[a-z0-9_-]+@[1-9][0-9]*#[a-z0-9_-]+$/i;
const text = value => typeof value === 'string' && value.trim().length > 0;
const is = (pattern, value) => typeof value === 'string' && pattern.test(value);
const bounded = (rows, max) => Array.isArray(rows) && rows.length > 0 && rows.length <= max;
const fields = ['cluster', 'se'];

function requireRecord(condition, message) {
  if (!condition) throw new Error(message);
}

export function fixturePayload(markdown) {
  requireRecord(typeof markdown === 'string' && Buffer.byteLength(markdown) <= maxBytes, 'Fixture exceeds size limit.');
  const openings = markdown.split(/\r?\n/).filter(line => line === '```' + tag);
  const block = /^```variable-role-and-se-lineage-v1\r?\n([\s\S]*?)\r?\n```$/m.exec(markdown.replaceAll('\r\n', '\n'));
  requireRecord(openings.length === 1 && block, 'Expected exactly one lineage fixture.');
  return block[1];
}

export function checkLineage(record) {
  const { variables, plan, fits } = record ?? {};
  requireRecord(bounded(variables, 16) && bounded(fits, 16), 'Expected bounded variable and fit records.');
  const byId = new Map();
  for (const row of variables) {
    requireRecord(is(/^[a-z][a-z0-9_]*$/, row?.id) && !byId.has(row.id) &&
      text(row.scale) && text(row.role) && text(row.reason), 'Missing or duplicate variable lineage.');
    requireRecord(row.status === 'unavailable'
      ? row.source === null && row.scale === 'unavailable (not measured)'
      : row.status === 'observed' && is(locator, row.source) && row.scale !== 'unavailable (not measured)',
    `Invalid evidence or unavailable status for ${row.id}.`);
    byId.set(row.id, row);
  }
  requireRecord(is(revision, plan?.id) && bounded(plan.variables, 16) &&
    new Set(plan.variables).size === plan.variables.length &&
    plan.variables.every(id => byId.get(id)?.status === 'observed') &&
    fields.every(field => text(plan.convention?.[field])), 'Invalid plan or unavailable fitted variable.');
  const seen = new Set();
  const findings = fits.map(fit => {
    requireRecord(is(revision, fit?.id) && !seen.has(fit.id) && fit.plan === plan.id &&
      fit.evidence === `${fit.id}#covariance` && fields.every(field => text(fit.convention?.[field])),
    `Missing, duplicate or misbound covariance evidence for ${fit?.id ?? '(unknown fit)'}.`);
    seen.add(fit.id);
    const changes = fields.filter(field => plan.convention[field] !== fit.convention[field]).map(field => ({
      field, declared: plan.convention[field], observed: fit.convention[field],
    }));
    const explanation = fit.explanation ?? null;
    if (explanation !== null) {
      requireRecord(changes.length > 0 && text(explanation.reason) && explanation.evidence === `${fit.id}#deviation`,
        `Misbound or inapplicable deviation explanation for ${fit.id}.`);
    }
    return {
      fit: fit.id, plan: fit.plan, evidence: fit.evidence, changes, explanation,
      status: changes.length ? (explanation ? 'documented-change' : 'unexplained-change') : 'matches-declaration',
    };
  });
  return { variables, declared: plan, findings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    requireRecord(process.argv.length === 3, `Usage: node check-${tag.slice(0, -3)}.mjs <fixture.md>`);
    const fd = openSync(process.argv[2], 'r');
    let markdown;
    try {
      const stat = fstatSync(fd);
      requireRecord(stat.isFile() && stat.size <= maxBytes, 'Expected a small local fixture file.');
      const bytes = Buffer.alloc(maxBytes + 1);
      let offset = 0;
      while (offset < bytes.length) {
        const count = readSync(fd, bytes, offset, bytes.length - offset, null);
        if (!count) break;
        offset += count;
      }
      markdown = bytes.toString('utf8', 0, offset);
    } finally {
      closeSync(fd);
    }
    console.log(JSON.stringify(checkLineage(JSON.parse(fixturePayload(markdown))), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
