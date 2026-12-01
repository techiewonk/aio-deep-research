import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkRepositoryLinks } from "../../scripts/check-repo-links.mjs";

test("repository check keeps project links and flags links to other code repositories", () => {
  const { repository } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  assert.doesNotThrow(() => checkRepositoryLinks(repository.url, "fixture"));
  assert.doesNotThrow(() => checkRepositoryLinks("https://docs.npmjs.com/trusted-publishers/", "fixture"));
  for (const host of ["github.com", "gitlab.com", "bitbucket.org", "codeberg.org", "raw.githubusercontent.com"]) {
    const another = ["https:", "", host, "fixture-owner", "fixture-project", "docs"].join("/");
    assert.throws(() => checkRepositoryLinks(another, "fixture"), /External repository reference/);
  }
  const git = ["git@", "github.com", ":", "fixture-owner", "/fixture-project.git"].join("");
  assert.throws(() => checkRepositoryLinks(git, "fixture"), /External repository reference/);
  const relative = ["", "", "github.com", "fixture-owner", "fixture-project"].join("/");
  assert.throws(() => checkRepositoryLinks(relative, "fixture"), /External repository reference/);
  const abbreviated = ["github:", "fixture-owner", "/fixture-project"].join("");
  assert.throws(() => checkRepositoryLinks(abbreviated, "fixture"), /External repository reference/);
});
