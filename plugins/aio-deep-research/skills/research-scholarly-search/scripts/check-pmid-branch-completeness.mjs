// Offline checker for a bounded synthetic replay, not a PubMed response parser.
const branches = ["controlled-term", "title-abstract"];
const pmid = value => typeof value === "string" && /^[1-9][0-9]{0,8}$/u.test(value) && value.trim() === value;
const text = (value, max) => typeof value === "string" && value.length <= max && Boolean(value.trim());
const count = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const list = (value, max, valid) => Array.isArray(value) && value.length <= max && value.every(valid);
const unique = value => new Set(value).size === value.length;
const shape = (value, ...keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const abstractUrl = id => `https://pubmed.ncbi.nlm.nih.gov/${id}/`;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function parse(source, label) {
  requireThat(typeof source === "string" && source.length <= 65_536, `${label}: expected bounded JSON text`);
  let data;
  try { data = JSON.parse(source); }
  catch { throw new Error(`${label}: invalid JSON`); }
  // The parser has validated the grammar. Scan tokens without interpreting braces inside strings.
  const stack = [];
  for (const [, string, colon, punctuation] of source.matchAll(/("(?:[^"\\]|\\[\s\S])*")([ \t\r\n]*:)?|([{}\[\]])/gu)) {
    if (punctuation === "{" || punctuation === "[") {
      stack.push(punctuation === "{" ? new Set() : null);
      requireThat(stack.length <= 8, `${label}: excessive JSON nesting`);
    } else if (punctuation) stack.pop();
    else if (colon) {
      const name = JSON.parse(string);
      const names = stack.at(-1);
      requireThat(!names.has(name), `${label}: duplicate JSON member`);
      names.add(name);
    }
  }
  return data;
}

function validatePins(pins) {
  requireThat(shape(pins, "schemaVersion", "sentinel", "abstracts", "searches") && pins.schemaVersion === 1 &&
    pmid(pins.sentinel) && list(pins.abstracts, 32, row => shape(row, "pmid", "url") && pmid(row.pmid) &&
      row.url === abstractUrl(row.pmid)) && unique(pins.abstracts.map(row => row.pmid)) &&
    shape(pins.searches, ...branches), "Invalid replay pins");
  for (const branch of branches) {
    const search = pins.searches[branch];
    requireThat(shape(search, "term", "pmids") && text(search.term, 64) &&
      list(search.pmids, 32, pmid) && unique(search.pmids), "Invalid pinned search");
  }
  const indexed = pins.searches["controlled-term"].pmids;
  const freeText = pins.searches["title-abstract"].pmids;
  const expected = new Set([...indexed, ...freeText]);
  requireThat(!indexed.includes(pins.sentinel) && freeText.includes(pins.sentinel) &&
    pins.abstracts.length === expected.size && pins.abstracts.every(row => expected.has(row.pmid)),
  "Pins must link the exact expected PMIDs and specify a title/abstract-only sentinel");
}

function validateReplay(replay) {
  requireThat(shape(replay, "schemaVersion", "records", "searches") && replay.schemaVersion === 1 &&
    list(replay.records, 32, row => shape(row, "pmid", "url", "title", "abstract", "indexTerms") &&
      pmid(row.pmid) && text(row.url, 256) && text(row.title, 256) && text(row.abstract, 1024) &&
      list(row.indexTerms, 8, term => text(term, 64)) && unique(row.indexTerms)) &&
    unique(replay.records.map(row => row.pmid)) && shape(replay.searches, ...branches), "Invalid synthetic replay");
}

function readSearch(row) {
  requireThat(shape(row, "term", "outcome", "total", "pages") && text(row.term, 64) &&
    list(row.pages, 8, page => shape(page, "number", "hasMore", "pmids") && count(page.number, 8) &&
      page.number > 0 && typeof page.hasMore === "boolean" && list(page.pmids, 32, pmid)), "Invalid search replay");
  requireThat((row.outcome === "failure" && row.total === null && row.pages.length === 0) ||
    (row.outcome === "success" && count(row.total, 32)), "Invalid search outcome");
}

function matches(branch, row, term) {
  // Exact, case-sensitive toy predicates; do not interpret provider syntax.
  return branch === "controlled-term" ? row.indexTerms.includes(term) :
    row.title.includes(term) || row.abstract.includes(term);
}

export function checkPmidBranchCompleteness(replayJson, pinsJson) {
  const pins = parse(pinsJson, "Pins");
  validatePins(pins);
  const replay = parse(replayJson, "Replay");
  validateReplay(replay);
  const records = new Map(replay.records.map(row => [row.pmid, row]));
  const expectedLinks = new Map(pins.abstracts.map(row => [row.pmid, row.url]));
  const searches = branches.map(branch => {
    const row = replay.searches[branch];
    readSearch(row);
    const pin = pins.searches[branch];
    const issues = [];
    if (row.term !== pin.term) issues.push("query-mismatch");
    if (row.outcome === "failure") return { branch, status: "provider-failure", retrieved: null,
      pageCount: 0, missingPmids: null, pmids: [], issues: [...issues, "provider-failure"] };

    const hits = row.pages.flatMap(page => page.pmids);
    const pmids = [...new Set(hits)];
    if (!row.pages.length || row.pages.at(-1).hasMore) issues.push("terminal-page-unverified");
    if (row.pages.some((page, i) => page.number !== i + 1 || (!page.hasMore && i < row.pages.length - 1) ||
        (!page.pmids.length && (row.pages.length !== 1 || row.total !== 0)))) issues.push("invalid-page-chain");
    if (hits.length !== row.total) issues.push("total-mismatch");
    if (pmids.length !== hits.length) issues.push("duplicate-pmid");
    const missingPmids = pin.pmids.filter(id => !pmids.includes(id));
    if (missingPmids.length) issues.push("missing-expected-pmid");
    if (pmids.some(id => !pin.pmids.includes(id))) issues.push("unexpected-pmid");
    if (pmids.some(id => !records.has(id) || !matches(branch, records.get(id), pin.term))) issues.push("branch-field-mismatch");
    return { branch, status: issues.length ? "incomplete" : hits.length ? "complete" : "terminal-zero",
      retrieved: hits.length, pageCount: row.pages.length, missingPmids, pmids, issues };
  });

  const heldLinks = [...expectedLinks].filter(([id, url]) => records.get(id)?.url === url)
    .map(([pmid, url]) => ({ pmid, url }));
  const abstractIssues = [];
  if (heldLinks.length !== expectedLinks.size) abstractIssues.push("missing-or-mismatched-abstract-link");
  if (replay.records.some(row => !expectedLinks.has(row.pmid))) abstractIssues.push("unexpected-abstract-record");
  const [indexed, freeText] = searches;
  const sentinel = records.get(pins.sentinel);
  const sentinelTitleAbstractOnly = ["complete", "terminal-zero"].includes(indexed.status) &&
    freeText.status === "complete" && sentinel?.indexTerms.length === 0 &&
    !indexed.pmids.includes(pins.sentinel) && freeText.pmids.includes(pins.sentinel);
  return { status: searches.every(row => row.issues.length === 0) && !abstractIssues.length &&
    sentinelTitleAbstractOnly ? "complete" : "incomplete", searches, heldLinks, abstractIssues, sentinelTitleAbstractOnly };
}
