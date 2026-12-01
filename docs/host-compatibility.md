# Local host compatibility

The same canonical skills can be built into two local plugin formats. Building creates a new folder. It does not register a marketplace, change global settings, grant permissions or invoke a model. By default it selects the three-skill starter pack. Use `--pack research-engineering` for that pack or `--all` to explicitly include every skill. Role definitions are omitted by default. Use `--all --with-roles` to include all 21. With a smaller pack, only roles whose mapped skills are all present are included. Claude Code receives native `agents/` definitions; Codex receives portable `roles/` documents, not automatically registered subagents.

The commands below run from a checkout. Without one, replace `node bin/aio-research.mjs` with `npx --yes aio-research@latest`; the README has the same steps in that form.

## Claude Code

From the repository root, with a new output path:

```sh
node bin/aio-research.mjs plugin --target claude-code --output ./aio-claude
claude plugin validate ./aio-claude --strict
claude --plugin-dir ./aio-claude
```

In a new session, use a namespaced skill such as `/aio-research:research-paper-retrieval`. Add `--with-hook` to the **build** command only if you want the included `SessionStart` hook. It adds static guidance and does not inspect project data, start workers or approve actions. Skills that require external tools or permitted retrieval still need separate authorization.

## Codex

```sh
node bin/aio-research.mjs plugin --target codex --output ./aio-codex
codex plugin marketplace add ./aio-codex
codex plugin add aio-research@aio-research-local
codex plugin list --marketplace aio-research-local
```

The output includes a local marketplace index plus the plugin under `plugins/aio-research/`. The last three commands register and install in the selected Codex configuration. To test without changing your ordinary configuration, point `CODEX_HOME` to a new isolated directory first. Start a fresh session for use. Codex builds reject `--with-hook`; the Claude startup hook is not a cross-host feature.

## Verified scope

Local checks exercise both generated formats and the hook script. The installed Claude Code CLI passed strict static validation, and Codex registered and installed the local plugin in an isolated home. No model-driven invocation, public marketplace submission, or deployment was performed. A static manifest check is not host execution or directory approval.
