# Verify a pinned finding locator

This check compares the exact cited line in a supplied snapshot buffer of at most 1 MiB; it does not read a path from the record or infer which line was meant.

## Exact path bytes and whole line

Call `reviewFindingAnchor(snapshot, finding)` with a `Map` of exact logical paths to source buffers (`null` for a known unreadable entry). Each finding carries `path`, `sha256`, a one-based `line`, and the verbatim whole-line `quote` without its terminator. The checker compares the source digest before inspecting the locator; it accepts LF or CRLF and decodes UTF-8 strictly. An identical sentence elsewhere is not a match at the cited locator. A frozen diff is treated as text: the line number is in the diff, not the source file named in its header.

Keep `unmatched-path` (including renames), `unreadable-source` (including malformed UTF-8), `stale-bytes`, `invalid-location`, and `quote-mismatch` distinct. None means there was no finding, and none triggers a search for a replacement location.
