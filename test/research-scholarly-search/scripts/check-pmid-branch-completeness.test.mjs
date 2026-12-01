import assert from "node:assert/strict";
import test from "node:test";
import { checkPmidBranchCompleteness } from "../../../skills/research-scholarly-search/scripts/check-pmid-branch-completeness.mjs";

// Invented identifiers, links and bibliographic text; no network access.
const pins = {
  schemaVersion: 1,
  sentinel: "900000317",
  abstracts: [
    { pmid: "900000209", url: "https://pubmed.ncbi.nlm.nih.gov/900000209/" },
    { pmid: "900000317", url: "https://pubmed.ncbi.nlm.nih.gov/900000317/" },
    { pmid: "900000108", url: "https://pubmed.ncbi.nlm.nih.gov/900000108/" },
  ],
  searches: {
    "controlled-term": { term: "Paper models", pmids: ["900000108", "900000209"] },
    "title-abstract": { term: "folded bridge", pmids: ["900000108", "900000209", "900000317"] },
  },
};

const replay = {
  schemaVersion: 1,
  searches: {
    "controlled-term": {
      term: "Paper models", outcome: "success", total: 2,
      pages: [{ number: 1, hasMore: false, pmids: ["900000108", "900000209"] }],
    },
    "title-abstract": {
      term: "folded bridge", outcome: "success", total: 3,
      pages: [
        { number: 1, hasMore: true, pmids: ["900000108", "900000209"] },
        { number: 2, hasMore: false, pmids: ["900000317"] },
      ],
    },
  },
  records: [
    { pmid: "900000317", url: "https://pubmed.ncbi.nlm.nih.gov/900000317/", indexTerms: [],
      title: "An unindexed paper model", abstract: "A folded bridge is the subject of this toy record." },
    { pmid: "900000108", url: "https://pubmed.ncbi.nlm.nih.gov/900000108/", indexTerms: ["Paper models"],
      title: "A folded bridge from a square", abstract: "An invented catalog entry about a model." },
    { pmid: "900000209", url: "https://pubmed.ncbi.nlm.nih.gov/900000209/", indexTerms: ["Paper models"],
      title: "A folded bridge from a rectangle", abstract: "A second invented catalog entry." },
  ],
};
const run = (snapshot = replay, expectations = pins) =>
  checkPmidBranchCompleteness(JSON.stringify(snapshot), JSON.stringify(expectations));

test("replays two title/abstract pages, joins three exact abstract links, and establishes sentinel provenance", () => {
  const receipt = run();
  assert.equal(receipt.status, "complete");
  assert.deepEqual(receipt.searches, [
    { branch: "controlled-term", status: "complete", pageCount: 1, retrieved: 2,
      missingPmids: [], pmids: ["900000108", "900000209"], issues: [] },
    { branch: "title-abstract", status: "complete", pageCount: 2, retrieved: 3,
      missingPmids: [], pmids: ["900000108", "900000209", "900000317"], issues: [] },
  ]);
  assert.deepEqual(receipt.heldLinks, pins.abstracts);
  assert.deepEqual(receipt.abstractIssues, []);
  assert.equal(receipt.sentinelTitleAbstractOnly, true);
});

test("a missing expected PMID blocks completeness even with the right total and three distinct IDs", () => {
  const changed = structuredClone(replay);
  changed.searches["title-abstract"].pages[1].pmids = ["900000430"];
  const receipt = run(changed);
  assert.equal(receipt.status, "incomplete");
  assert.equal(receipt.searches[1].retrieved, 3);
  assert.deepEqual(receipt.searches[1].missingPmids, ["900000317"]);
  assert.deepEqual(receipt.searches[1].issues, ["missing-expected-pmid", "unexpected-pmid", "branch-field-mismatch"]);
  assert.equal(receipt.sentinelTitleAbstractOnly, false);
});

test("links must belong to the same PMID and match literally", () => {
  for (const wrong of ["https://pubmed.ncbi.nlm.nih.gov/900000108/", "https://pubmed.ncbi.nlm.nih.gov/900000317/#abstract"]) {
    const changed = structuredClone(replay);
    changed.records[0].url = wrong;
    const receipt = run(changed);
    assert.equal(receipt.status, "incomplete");
    assert.deepEqual(receipt.abstractIssues, ["missing-or-mismatched-abstract-link"]);
    assert.deepEqual(receipt.heldLinks, [pins.abstracts[0], pins.abstracts[2]]);
  }
});

test("a terminal empty page proves zero, but absent or nonterminal pages and provider failure do not", () => {
  const changed = structuredClone(replay);
  const zeroPins = structuredClone(pins);
  zeroPins.searches["controlled-term"] = { term: "Glass models", pmids: [] };
  changed.searches["controlled-term"] = { term: "Glass models", outcome: "success", total: 0,
    pages: [{ number: 1, hasMore: false, pmids: [] }] };
  const zero = run(changed, zeroPins);
  assert.equal(zero.status, "complete");
  assert.equal(zero.searches[0].status, "terminal-zero");
  assert.equal(zero.searches[0].retrieved, 0);
  changed.searches["controlled-term"].pages[0].hasMore = true;
  assert.equal(run(changed, zeroPins).searches[0].status, "incomplete");
  changed.searches["controlled-term"].pages = [];
  assert.equal(run(changed, zeroPins).searches[0].status, "incomplete");
  changed.searches["controlled-term"] = { term: "Glass models", outcome: "failure", total: null, pages: [] };
  const failed = run(changed, zeroPins);
  assert.equal(failed.status, "incomplete");
  assert.equal(failed.searches[0].status, "provider-failure");
  assert.equal(failed.searches[0].retrieved, null);
  assert.equal(failed.sentinelTitleAbstractOnly, false);
  changed.searches["controlled-term"].total = 0;
  assert.throws(() => run(changed, zeroPins), /Invalid search outcome/);
});

test("sentinel evidence fails on indexed leakage, indexed metadata, or a match outside title and abstract", () => {
  for (const mutate of [
    changed => { changed.searches["controlled-term"].pages[0].pmids.push("900000317"); changed.searches["controlled-term"].total = 3; },
    changed => { changed.records[0].indexTerms = ["Unrelated heading"]; },
    changed => { changed.records[0].abstract = "An unrelated toy abstract."; },
  ]) {
    const changed = structuredClone(replay);
    mutate(changed);
    const receipt = run(changed);
    assert.equal(receipt.status, "incomplete");
    assert.equal(receipt.sentinelTitleAbstractOnly, false);
  }
});

test("blocks a broken page chain, duplicated hits, and a branch term that differs from its pin", () => {
  for (const [mutate, issue] of [
    [branch => { branch.pages[0].hasMore = false; }, "invalid-page-chain"],
    [branch => { branch.pages[1].number = 1; }, "invalid-page-chain"],
    [branch => { branch.pages[1].pmids = ["900000108"]; }, "duplicate-pmid"],
    [branch => { branch.term += " "; }, "query-mismatch"],
  ]) {
    const changed = structuredClone(replay);
    mutate(changed.searches["title-abstract"]);
    const receipt = run(changed);
    assert.equal(receipt.status, "incomplete");
    assert.ok(receipt.searches[1].issues.includes(issue));
  }
});

test("rejects ambiguous or malformed input and enforces replay bounds", () => {
  const pinJson = JSON.stringify(pins);
  const replayJson = JSON.stringify(replay);
  assert.throws(() => checkPmidBranchCompleteness(replayJson, "{"), /invalid JSON/);
  assert.throws(() => checkPmidBranchCompleteness(replayJson,
    pinJson.replace('"sentinel":', '"sentinel":"900000999","senti\\u006eel":')), /duplicate JSON member/);
  assert.throws(() => checkPmidBranchCompleteness(
    replayJson.replace('"hasMore":true', '"hasMore":false,"hasMore":true'), pinJson), /duplicate JSON member/);
  assert.throws(() => checkPmidBranchCompleteness(replayJson.replace('"number":1', '"number":"1"'), pinJson), /Invalid search replay/);
  assert.throws(() => checkPmidBranchCompleteness(replayJson.replace('"900000108"', '900000108'), pinJson), /Invalid search replay/);
  assert.throws(() => checkPmidBranchCompleteness(replayJson.replace('"title":', '"extra":true,"title":'), pinJson), /Invalid synthetic replay/);
  assert.throws(() => checkPmidBranchCompleteness(replayJson + " ".repeat(65_536), pinJson), /expected bounded JSON text/);
});
