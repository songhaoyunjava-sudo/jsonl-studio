# JSONL Studio

A local-first JSONL reader and JSON workbench built with Electron, Vue and Element Plus. Open a local file, find the record you need, and inspect its original text without uploading it.

## Run from source

With Node.js 24 and npm, run `npm ci`, `npm run build`, then `npm run desktop`. Run `npm run dev` for the browser UI, or `npm test` for the test suite.

- Read, search, filter, and export JSONL records. Original line numbers are preserved.
- Inspect logs or supported AI conversation and tool-call records.
- Format, validate, sort, minify, query by JSON Pointer, or structurally compare JSON. The workbench preserves number literals without rounding.

Try the [synthetic JSONL fixture](../examples/sample.jsonl) and [JSON fixture](../examples/sample.json). JSONL files are capped at 100 MiB; follow mode rereads modified files. The JSON workbench accepts files up to 2 MiB. Native Windows startup and log rotation are not verified yet.

Please file issues with synthetic or sanitized data. Source is distributed under the [MIT License](../LICENSE).
