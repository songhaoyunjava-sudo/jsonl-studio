# JSONL Studio

A local-first JSONL reader and JSON workbench built with Electron, Vue and Element Plus. Open a local file, find the record you need, and inspect its original text without uploading it.

## Run from source

With Node.js 24 and npm, run `npm ci`, `npm run build`, then `npm run desktop`. Run `npm run dev` for the browser UI, or `npm test` for the test suite.

- Read, search, filter, and export JSONL records. Original line numbers are preserved.
- Inspect logs or supported AI conversation and tool-call records.
- Format, validate, sort, minify, query by JSON Pointer, or structurally compare JSON. The workbench preserves number literals without rounding.

Try the [synthetic JSONL fixture](../examples/sample.jsonl) and [JSON fixture](../examples/sample.json). JSONL files are capped at 2 GiB and 10 million nonblank records. The index retains byte offsets, reads bodies on demand, and processes appends incrementally. The JSON workbench accepts files up to 16 MiB. See the [large-file spec and benchmark](../specs/004-large-files.md) for limitations. The Mac and Windows desktop UI has not been fully smoke-tested on real machines.

Please file issues with synthetic or sanitized data. Source is distributed under the [MIT License](../LICENSE).
