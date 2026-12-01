# Paired differences fixture

Protocol `paired-difference-v1`. Each synthetic row contains `baseline` and `candidate` integer measurements in the same unit. For each row subtract baseline from candidate. Record the pair count, total difference and arithmetic mean difference in fixture units. This example has three pairs with differences `2`, `-1` and `2`, for a sum of `3` and a mean of `1`.

Use only finite safe integer inputs and no more than 10,000 rows. Reject missing pairs, non-integer values and unsafe intermediate sums. A zero mean is a valid descriptive result, not a statistical test or an execution error. Use the exact input bytes and runner revision for verification. This example has no external dependencies, authorization for live work, or inferential claim.
