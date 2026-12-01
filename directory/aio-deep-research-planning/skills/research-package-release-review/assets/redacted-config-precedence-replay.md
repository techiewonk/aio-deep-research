# Redacted configuration precedence replay

Run this offline check with Node.js 22 or newer from the package root:

```sh
node skills/research-package-release-review/scripts/check-redacted-config-precedence-replay.mjs
```

The [checker](../scripts/check-redacted-config-precedence-replay.mjs) uses only two embedded fictional settings layers. It takes no arguments and does not open host settings or load components. This is a replay of a toy policy, not a check of the host's precedence rules, runtime state, or release readiness.

Each layer is UTF-8 with LF line endings, including a final LF. The checker validates the exact byte length and SHA-256 of both layers before interpreting any records.

| Virtual layer | Bytes | SHA-256 |
| --- | ---: | --- |
| `global` | 196 | `9f41313ca7d17c6f5d2b7eb0b411d1a080ce2b9567ccfbfe4b3723f05844d09e` |
| `project` | 200 | `cf3df30c7467fa40569503246293aefd952af1254467ba9afa4a2fd0c41db2e5` |

In the replay, a project option conflicts with a global option when their IDs match but their values differ. A project instruction shadows a global instruction with the same ID. Component declarations are checked against a fictional approval list, not against anything installed on the host.

A successful replay emits only the scope, counts, and finding codes with 1-based virtual locations. It does not emit IDs, settings values, instruction text, component names, or host paths.

| Finding code | Count | Location | Related location |
| --- | ---: | --- | --- |
| `precedence-conflict` | 1 | `project:1` | `global:1` |
| `shadowed-instruction` | 1 | `global:2` | `project:2` |
| `unapproved-component` | 1 | `project:3` | — |

Exit status `0` means the replay completed, not that it found no issues. An argument (`2`) or replay failure (`1`) produces no findings or settings data.
