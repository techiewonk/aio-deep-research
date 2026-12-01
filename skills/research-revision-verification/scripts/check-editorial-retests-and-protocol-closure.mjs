import { createHash } from 'node:crypto';

// Pure checks for the bounded, original fixtures documented in the companion asset.
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function staleDemoReferences(priorName, currentName, pages) {
  if (priorName === currentName) return [];
  return Object.entries(pages).flatMap(([page, text]) => text.split('\n').flatMap((line, i) => {
    if (!line.includes(`\`${priorName}\``) && !line.includes(`](${priorName})`)) return [];
    const kind = line.startsWith('Caption: ') ? 'caption' : line.startsWith('Nav: ') ? 'navigation' : 'prose';
    return [{ page, line: i + 1, kind, stale: priorName, expected: currentName }];
  }));
}

export function scheduleAudits(processes, reviewers) {
  return [...processes].sort((a, b) => b.impact - a.impact || b.occurrences - a.occurrences)
    .map(({ id, owner, proposed, nextBatch, checkOn }) => {
      const eligible = reviewers.filter(reviewer => reviewer !== owner);
      return { id, owner, proposed, independent: eligible.includes(proposed),
        reviewer: eligible.includes(proposed) ? proposed : eligible[0] ?? null, nextBatch, checkOn };
    });
}

export function checkNextBatch(audit, priorState, observation) {
  if (!audit.reviewer || audit.reviewer === audit.owner || !observation || observation.reviewer !== audit.reviewer ||
      observation.batch !== audit.nextBatch || observation.date !== audit.checkOn || !observation.rows?.length ||
      !observation.rows.every(row => typeof row.label === 'string' && typeof row.expected === 'string')) return 'pending';
  if (observation.rows.every(row => row.label === row.expected)) return 'effective';
  return priorState === 'fixed' ? 'reopened' : 'open';
}

// The fixture grammar is intentionally not general Markdown: H3s and stable
// single-line paragraphs only, with explicit markers for evidence and citations.
export function manuscriptLedger(text) {
  const sections = [];
  const paragraphs = new Map();
  const citations = [];
  const negative = new Map();
  let section;
  for (const line of text.split('\n')) {
    if (!line) continue;
    const heading = /^### ([A-Za-z0-9-]+)$/.exec(line);
    if (heading) {
      section = heading[1];
      if (sections.includes(section)) throw new Error('Duplicate section.');
      sections.push(section);
      continue;
    }
    const paragraph = /^\[([A-Za-z0-9-]+)\] (.+)$/.exec(line);
    if (!section || !paragraph || paragraphs.has(paragraph[1])) throw new Error('Invalid fixture paragraph.');
    const [, id, body] = paragraph;
    paragraphs.set(id, { section, sha256: sha(line), body });
    for (const cite of body.matchAll(/\{cite:([\w-]+)\}/g)) {
      citations.push({ cite: cite[1], section, paragraph: id, at: cite.index });
    }
    if (body.startsWith('Negative case: ')) negative.set(id, body);
  }
  if (!sections.length) throw new Error('Missing fixture sections.');
  return { sections, paragraphs, citations, negative };
}

export function checkEditorialMerge(reviewed, candidateText) {
  const candidate = manuscriptLedger(candidateText);
  const findings = [];
  for (const section of candidate.sections) {
    if (!reviewed.sections.includes(section)) findings.push({ code: 'unreviewed-h3', section });
  }
  for (const section of reviewed.sections) {
    if (!candidate.sections.includes(section)) findings.push({ code: 'removed-h3', section });
  }
  const retained = candidate.sections.filter(section => reviewed.sections.includes(section));
  const reviewedRetained = reviewed.sections.filter(section => retained.includes(section));
  if (retained.some((section, i) => section !== reviewedRetained[i])) {
    findings.push({ code: 'reordered-h3', sections: retained });
  }
  for (const [paragraph, pin] of candidate.paragraphs) {
    if (reviewed.sections.includes(pin.section) && !reviewed.paragraphs.has(paragraph)) {
      findings.push({ code: 'unreviewed-paragraph', section: pin.section, paragraph });
    }
  }
  for (const [paragraph, pin] of reviewed.paragraphs) {
    const current = candidate.paragraphs.get(paragraph);
    if (!current || current.section !== pin.section || current.sha256 !== pin.sha256) {
      findings.push({ code: 'stale-paragraph', section: pin.section, paragraph,
        reviewedSha256: pin.sha256, candidateSha256: current?.sha256 ?? null });
    }
  }
  return { scope: 'editorial-only', merge: findings.length ? 'blocked' : 'clear', findings };
}

export function queueCadence(text, origins) {
  const ledger = manuscriptLedger(text);
  const findings = [];
  for (const [paragraph, { section, body }] of ledger.paragraphs) {
    // Exact fixture defect: a writer handoff token leaked into a generated transition.
    if (body.includes('[[GENERATED HANDOFF]]')) {
      findings.push({ code: 'generated-handoff', section, paragraph, origin: origins[paragraph] ?? null });
    }
  }
  return { tree: ledger.sections, sha256: sha(text), findings };
}

export function styleEvidenceStatus(report, currentText) {
  return report.sha256 !== sha(currentText) ? 'stale' : report.findings.length ? 'findings' : 'current-pass';
}

export function checkCleanup(priorText, candidateText) {
  const prior = manuscriptLedger(priorText);
  const candidate = manuscriptLedger(candidateText);
  const findings = [];
  for (const cite of prior.citations) {
    if (!candidate.citations.some(row => row.cite === cite.cite && row.section === cite.section &&
        row.paragraph === cite.paragraph && row.at === cite.at)) findings.push({ code: 'citation-moved-or-lost', ...cite });
  }
  for (const [paragraph, body] of prior.negative) {
    if (candidate.negative.get(paragraph) !== body) findings.push({ code: 'negative-case-lost', paragraph });
  }
  return { disposition: findings.length ? 'reject' : 'accept', findings };
}

// Requirements and their gap IDs/check IDs are the stable side of the crosswalk;
// protocol assertions and replay receipts are the revision-specific side.
export function crosswalk(requirements, protocolBytes, priorRows = [], receipts = []) {
  const protocol = JSON.parse(protocolBytes);
  const protocolSha256 = sha(protocolBytes);
  return requirements.map(({ id, gapId, checkId, assertions }) => {
    const matched = assertions.filter(([key, value]) => Object.hasOwn(protocol, key) && protocol[key] === value);
    const coverage = matched.length === assertions.length ? 'evidenced' : matched.length ? 'partial' : 'absent';
    const prior = priorRows.find(row => row.id === id);
    if (prior && (prior.gapId !== gapId || prior.checkId !== checkId)) throw new Error('Gap or closure check changed.');
    const requiresClosure = coverage !== 'evidenced' || Boolean(prior?.requiresClosure);
    const currentPass = receipts.some(row => row.gapId === gapId && row.checkId === checkId &&
      row.protocolSha256 === protocolSha256 && row.verdict === 'pass');
    return { id, gapId, checkId, protocolSha256, coverage, matched: matched.map(([key]) => key), requiresClosure,
      disposition: !requiresClosure ? 'not-a-gap' : coverage === 'evidenced' && currentPass ? 'closed' : 'open' };
  });
}
