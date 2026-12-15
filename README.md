# Fastest Nested JSON Flattener to Dotted CSV

![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/inikangai14-sys/fastest-nested-json-flattener/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/inikangai14-sys/fastest-nested-json-flattener/reward.svg)

Entry for the [make.fun bounty](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce):
flatten a JSON array of nested objects into a dotted-column CSV table in
pure Node.js, least CPU time wins.

## How it works

`node main.ts` (a one-line shim into `main.mjs`) reads the single file in
`/input` (or `MAKEFUN_INPUT_DIR`) and writes the matching `.out` file to
`/output` (or `MAKEFUN_OUTPUT_DIR`).

- One `JSON.parse`, then a recursive walk that records each row as a sparse
  list of (column index, escaped cell) pairs. Column names live in a
  null-prototype object, so keys like `__proto__` and `constructor` are safe.
- Columns are sorted with JavaScript's default sort (UTF-16 code units);
  a remap table turns first-seen indices into sorted positions.
- Sparse rows are emitted by sorting the touched positions with a native
  `Int32Array` sort and filling gaps with comma runs, instead of joining a
  mostly-empty cell array; dense rows use a reused cell array and `join`.
- CSV quoting is minimal: quote only for comma, quote, LF or CR, doubling
  inner quotes. Short fields scan by hand, long fields use `indexOf`, and
  array cells (compact `JSON.stringify` text, which never holds a literal
  LF/CR) only check for comma and quote.
- Output accumulates into a rope string flushed to disk in ~256 KB pieces.
