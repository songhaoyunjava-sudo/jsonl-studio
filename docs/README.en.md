<p align="center"><img src="../public/brand/jsonl-studio.png" alt="JSONL Studio logo" width="96" height="96"></p>

# JSONL Studio

A local-first JSONL reader and JSON workbench. Search large logs, inspect individual records, and format or compare JSON without writing a script. Files are processed locally and are never modified.

[中文](../README.md) · [Desktop downloads](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.0) · [Contributing](../CONTRIBUTING.md)

## Download

The v0.5.0 desktop downloads are pre-release ZIPs. Choose **macOS arm64** for Apple silicon, **macOS x64** for Intel Macs, or **Windows x64**. Extract the whole archive before opening `JSONL Studio.app` or `JSONL Studio.exe`. macOS packages are not notarized, and the Windows package is unsigned. Verify the archive against `SHA256SUMS.txt` on the release page.

> The screenshots show the current `main` branch using synthetic data. The light UI, new logo, empty startup, and Go to Line are source-only changes, not part of the v0.5.0 downloads.

## Workflows

1. **Read JSONL or NDJSON.** Open a file or use the folder sidebar, search its content, filter parsing errors, and inspect the selected record as a tree, formatted JSON, or raw text. Use Live Logs to follow appends. In `main`, Go to Line uses the physical line number, clears active filters on success, and pauses following so the selected record stays in view. Try line 172 in the [synthetic log](../examples/request-trace.ndjson).
2. **Analyze JSON.** Open or paste a document, or send a JSONL record from the reader. Validate, format, minify, sort keys, or inspect values with JSON Pointer. The workbench preserves number literals, including long integers and high-precision decimals.
3. **Compare JSON.** Paste or open two documents. Compare lists additions, removals, and changes by path; property order in an object does not count as a change.

![JSONL reader with a selected record and tree inspector](screenshots/reader.webp)

![Precision-preserving formatting in the JSON workbench](screenshots/analyzer.webp)

![Two JSON documents with a structural diff below](screenshots/compare.webp)

JSONL supports files up to 2 GiB and 10 million nonblank records. The first full-text search may scan the file. A single analysis document supports up to 16 MiB, 100,000 nodes, and 128 levels; filtered JSONL exports are limited to 128 MiB. Folder browsing is nonrecursive. See the [large-file specification](../specs/004-large-files.md).

## Run from source

Use Node.js 24 and npm.

```sh
git clone https://github.com/songhaoyunjava-sudo/jsonl-studio.git
cd jsonl-studio
npm ci
npm run build
npm run desktop
```

Use `npm run dev` for the browser UI or `npm test` for tests. Use the desktop app for sustained file following. Source is [MIT-licensed](../LICENSE).
