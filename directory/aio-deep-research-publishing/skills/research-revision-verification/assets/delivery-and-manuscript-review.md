# Local delivery, finding anchors, and patch scope

These R36 examples are fictional. From the source checkout, run:

```sh
node --test test/research-revision-verification/scripts/check-delivery-and-manuscript-review.test.mjs
```

The standard-library module `scripts/check-delivery-and-manuscript-review.mjs` (relative to this skill) exposes three read-only checks for caller-supplied records and in-memory buffers of at most 1 MiB. It does not read paths from records, run tools, write a manuscript, contact recipients, or change permissions. Keep the original records and the derived observations separately.

## Recipient delivery

[Dated grant and denial records](recipient-access-evidence.md#dated-grant-and-denial-records)

## Pinned finding anchor

[Exact path, bytes and whole line](pinned-finding-locators.md#exact-path-bytes-and-whole-line)

## Exact manuscript patch scope

[One approved plain line](manuscript-patch-scope.md#one-approved-plain-line)
