---
name: research-experiment-execution
description: Plan, smoke-test, execute, or inspect a research run using a reviewed protocol, a recorded baseline, frozen inputs, and a versioned run manifest.
---

# Run a research experiment

## Before running

Record the protocol revision, comparison, expected output shape, input digests, code and environment versions, and authorization. Take the inspection route if a run already exists. If an input changed, start a new run linked to the previous one instead of overwriting its record. If the required approval or input is missing, report what is blocked.

Run a small fixture first. Test both a valid result and a known bad input. A failed smoke test sends the task back to setup. A value of zero, or a result that does not support a hypothesis, is not an execution error.

## Execute and hand off

Record inputs, command, status, observed output, and any deviation for each attempt. Preserve failed attempts and valid null outcomes separately. Give a separate verifier the exact artifacts and check to repeat; successful execution alone does not verify a research claim.

## Runnable local fixture

From this bundle directory with Node.js 22 or later:

```sh
node scripts/paired-run.mjs run assets/paired-fixture.json > run.json
node scripts/paired-run.mjs verify assets/paired-fixture.json run.json
```

Use a new output filename for every attempt. The bundled script uses only a local synthetic fixture and writes its receipt to standard output. The receipt binds the input and runner digests to a paired difference calculation; the verify mode recomputes and compares the full receipt. It does not run external commands or perform inference. See [the fixture protocol](assets/protocol.md) for the exact calculation and intended checks.
