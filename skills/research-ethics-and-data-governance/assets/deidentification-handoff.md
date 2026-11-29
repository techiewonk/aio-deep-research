# Synthetic de-identification handoff case

A data steward receives a proposed export with names removed. A summary, generated inside the restricted environment, shows that an exact visit timestamp and a rare category could still identify someone when combined. The export has no approval for its proposed recipients.

Do not release the export. Record the issue without quoting any row, and return the proposal to the steward. Any revised transformation needs a fresh review tied to the exact input, rules, output, recipients, and intended use. Retain linkage keys only in their separately approved environment. A changed recipient list reopens review even when the bytes are unchanged.

This case demonstrates a blocked handoff. It does not implement de-identification, establish legal compliance, or estimate re-identification risk.
