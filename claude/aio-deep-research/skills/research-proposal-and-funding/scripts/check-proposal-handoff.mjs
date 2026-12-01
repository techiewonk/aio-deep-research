import { createHash } from 'node:crypto';

const digest = text => createHash('sha256').update(text).digest('hex');
const byteLimit = 32 * 1024;
const fail = message => { throw new Error(message); };

function parseSnapshot(line) {
  const record = JSON.parse(line, (_key, value, context) => {
    if (typeof value === 'number' && (!/^(?:0|[1-9][0-9]*)$/.test(context.source) || !Number.isSafeInteger(value))) {
      fail('Numbers must be nonnegative safe integers written in decimal.');
    }
    return value;
  });
  // Syntax is already valid. Consume whole strings and capture the colon only for member names.
  const objects = [];
  for (const [token, string, colon] of line.matchAll(/("(?:[^"\\]|\\.)*")([\t ]*:)?|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (colon) {
      const key = JSON.parse(string);
      const keys = objects.at(-1);
      if (keys.has(key)) fail('Duplicate JSON object key.');
      keys.add(key);
    }
  }
  return record;
}

function shape(row, keys, label) {
  if (!row || typeof row !== 'object' || Array.isArray(row) ||
      Object.keys(row).length !== keys.length || keys.some(key => !Object.hasOwn(row, key))) {
    fail(`Invalid fields in ${label}.`);
  }
}

const id = value => typeof value === 'string' && value === value.trim() && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 400;
const positive = value => Number.isSafeInteger(value) && value > 0;
const sha = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]{64}$/.test(value);

function rows(entries, keys, identity, label, valid, min = 0) {
  if (!Array.isArray(entries) || entries.length < min || entries.length > 32) fail(`Invalid ${label} count.`);
  const byId = new Map();
  for (const row of entries) {
    shape(row, keys, label);
    if (!id(row[identity]) || !valid(row)) fail(`Invalid ${label} values.`);
    if (byId.has(row[identity])) fail(`Duplicate ${label} ${identity}.`);
    byId.set(row[identity], row);
  }
  return byId;
}

function snapshot(record, kind, fields) {
  shape(record, ['schemaVersion', 'kind', 'id', 'revision', ...fields], kind);
  if (record.schemaVersion !== 1 || record.kind !== kind || !id(record.id) || !id(record.revision)) {
    fail(`Expected a version 1 ${kind} snapshot with an id and revision.`);
  }
}

function review([call, proposal, crosswalk], [callSha256, proposalSha256, crosswalkSha256]) {
  snapshot(call, 'fictional-call', ['requirements']);
  snapshot(proposal, 'fictional-proposal', ['milestones', 'budget']);
  snapshot(crosswalk, 'fictional-crosswalk', ['callSha256', 'proposalSha256', 'links']);
  if (!sha(crosswalk.callSha256) || !sha(crosswalk.proposalSha256)) fail('Invalid crosswalk snapshot digests.');

  const requirements = rows(call.requirements, ['id', 'clause', 'text', 'milestoneId', 'minimumUnits'], 'id', 'requirement',
    row => text(row.clause) && text(row.text) && id(row.milestoneId) && positive(row.minimumUnits), 1);
  if (new Set(call.requirements.map(row => row.milestoneId)).size !== requirements.size) fail('Duplicate required milestone id.');
  const milestones = rows(proposal.milestones, ['id', 'requirementId', 'deliverable', 'dueMonth'], 'id', 'milestone',
    row => id(row.requirementId) && text(row.deliverable) && positive(row.dueMonth));
  const budgets = rows(proposal.budget, ['id', 'milestoneId', 'units'], 'milestoneId', 'budget line',
    row => id(row.id) && milestones.has(row.milestoneId) && positive(row.units));
  if (new Set(proposal.budget.map(row => row.id)).size !== budgets.size) fail('Duplicate budget line id.');
  const links = rows(crosswalk.links, ['requirementId', 'milestoneId', 'budgetLineId', 'units'], 'requirementId', 'crosswalk link',
    row => requirements.has(row.requirementId) && id(row.milestoneId) &&
      (row.budgetLineId === null || id(row.budgetLineId)) && (row.units === null || positive(row.units)));

  const anchor = ({ id, revision }, sha256) => ({ id, revision, sha256 });
  const callRef = anchor(call, callSha256);
  const proposalRef = anchor(proposal, proposalSha256);
  const stale = crosswalk.callSha256 !== callSha256 || crosswalk.proposalSha256 !== proposalSha256;
  const findings = [];
  for (const requirement of requirements.values()) {
    const { id: requirementId, milestoneId, minimumUnits } = requirement;
    const milestone = milestones.get(milestoneId);
    const budget = budgets.get(milestoneId) ?? null;
    const link = links.get(requirementId) ?? null;
    let code, action;
    if (stale) {
      code = 'stale-crosswalk'; action = 'Rebuild the links against the exact current call and proposal snapshots.';
    } else if (milestone?.requirementId !== requirementId) {
      code = 'milestone-not-linked'; action = 'Record the required milestone under this requirement in the proposal.';
    } else if (!budget) {
      code = 'missing-budget-line'; action = 'Add a proposal budget line for this milestone and link it in the revised crosswalk.';
    } else if (budget.units < minimumUnits) {
      code = 'insufficient-budget'; action = 'Revise the proposal allocation to meet the required minimum and update the crosswalk.';
    } else if (link?.milestoneId !== milestoneId || link.budgetLineId !== budget.id || link.units !== budget.units) {
      code = 'crosswalk-link-mismatch'; action = 'Link this requirement to the exact milestone, budget line and amount in the proposal.';
    }
    if (code) findings.push({ code, call: callRef, requirement, proposal: proposalRef, observedBudget: budget, crosswalkLink: link, action });
  }
  return {
    schemaVersion: 1, kind: 'fictional-proposal-handoff-review', status: findings.length ? 'blocked' : 'consistent',
    call: callRef, proposal: proposalRef, crosswalk: anchor(crosswalk, crosswalkSha256),
    crosswalkTargets: { callSha256: crosswalk.callSha256, proposalSha256: crosswalk.proposalSha256 },
    findings,
    limits: 'Checks supplied fictional snapshots only, not authenticity, cost estimates, eligibility or approval. Does not contact funders, handle money or submit.',
  };
}

async function main() {
  if (process.argv.length !== 2) fail('Expected three JSON Lines snapshots on stdin; no arguments.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > byteLimit) fail('Input exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const lines = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks)).split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  if (lines.length !== 3 || lines.some(line => !line.trim() || /[\r﻿]/u.test(line))) {
    fail('Expected three nonblank UTF-8 JSON Lines without a BOM.');
  }
  const report = review(lines.map(parseSnapshot), lines.map(digest));
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exitCode = report.findings.length ? 1 : 0;
}

try { await main(); }
catch (error) {
  process.stderr.write(`${error instanceof SyntaxError ? 'Invalid JSON snapshot.' : error.message}\n`);
  process.exitCode = 2;
}
