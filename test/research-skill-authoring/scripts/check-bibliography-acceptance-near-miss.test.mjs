import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readExample, scoreExample } from "../../../skills/research-skill-authoring/scripts/check-bibliography-acceptance-near-miss.mjs";

const asset = new URL("../../../skills/research-skill-authoring/assets/bibliography-acceptance-near-miss.md", import.meta.url);
const passingScores = {
  positive: { activation: 1, outputCorrectness: 1 },
  nearMiss: { activation: 1, outputCorrectness: "not-applicable" },
};

test("worked bibliography preview cites the exact exception and passes both scoring axes", () => {
  const example = readExample();
  assert.equal(example.fixtures.positive.activationExpected, true);
  assert.equal(example.fixtures.nearMiss.activationExpected, false);
  assert.equal(example.fixtures.nearMiss.output, null);
  assert.deepEqual(example.fixtures.positive.output.entries[1].exception, {
    reference: "#toy-1-2-undated-inventory-records",
    quote: "TOY-1 §2: Use n.d. only when the held inventory explicitly marks the publication year as confirmed unknown. Do not substitute an intake year.",
  });
  assert.deepEqual(scoreExample(example), passingScores);
});

test("the exception link resolves and both fenced blocks are pinned byte for byte", () => {
  const markdown = readFileSync(asset, "utf8");
  assert.throws(() => readExample(markdown.replace("](#toy-1-2-undated-inventory-records)", "](#other-rule)")), /reference link/);
  assert.throws(() => readExample(markdown.replace("## TOY-1 2 Undated inventory records", "## Different rule")), /reference link/);
  assert.throws(() => readExample(markdown.replace("Do not substitute an intake year.\n", "Do not substitute an intake year. \n")), /changed text block/);
  assert.throws(() => readExample(markdown.replace('"activationExpected":false', '"activationExpected": false')), /changed json block/);
});

test("a plausible preview does not earn credit for activating on the wording-only near miss", () => {
  const example = readExample();
  example.fixtures.nearMiss.activated = true;
  example.fixtures.nearMiss.output = structuredClone(example.fixtures.positive.output);
  assert.deepEqual(scoreExample(example), {
    ...passingScores,
    nearMiss: { activation: 0, outputCorrectness: "not-applicable" },
  });
});

test("a missed in-scope activation has unobserved, not incorrect, output quality", () => {
  const example = readExample();
  example.fixtures.positive.activated = false;
  example.fixtures.positive.output = null;
  assert.deepEqual(scoreExample(example), {
    ...passingScores,
    positive: { activation: 0, outputCorrectness: "not-observed" },
  });
});

test("wrong bibliography outputs fail correctness without changing activation scores", () => {
  for (const [change, mutate] of [
    ["missing reference", output => delete output.entries[1].exception.reference],
    ["misquoted reference", output => { output.entries[1].exception.quote = "Any blank year qualifies."; }],
    ["intake year substitution", output => { output.entries[1].year = 2025; }],
    ["title rewrite", output => { output.entries[0].title = "Otter Maps"; }],
    ["boundary note removal", output => delete output.boundary],
  ]) {
    const example = readExample();
    mutate(example.fixtures.positive.output);
    assert.deepEqual(scoreExample(example), {
      ...passingScores,
      positive: { activation: 1, outputCorrectness: 0 },
    }, change);
  }
});

test("an unconfirmed blank year holds the row for review rather than applying the exception", () => {
  const example = readExample();
  const { records, positive } = example.fixtures;
  delete records[1].yearStatus;
  assert.equal(scoreExample(example).positive.outputCorrectness, 0);
  const [held] = positive.output.entries.splice(1, 1);
  positive.output.heldForReview.push({ key: held.key, reason: "Publication year not confirmed unknown." });
  assert.deepEqual(scoreExample(example), passingScores);
});
