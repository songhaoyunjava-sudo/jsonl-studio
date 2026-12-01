<p align="center"><img src="../public/brand/jsonl-studio.png" alt="JSONL Studio logo" width="96" height="96"></p>

# JSONL Studio

A local-first JSONL reader and JSON workbench. Search large logs, inspect individual records, and format or compare JSON without writing a script. Files are processed locally and are never modified.

[中文](../README.md) · [Desktop downloads](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.1) · [Contributing](../CONTRIBUTING.md)

## Download

Choose your installer on the [v0.5.1 prerelease page](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.1):

- **macOS arm64** (Apple silicon) or **macOS x64** (Intel): open the DMG and drag the app to Applications.
- **Windows x64**: run `JSONL-Studio-0.5.1-Windows-x64-Setup.exe`.

The Mac app is ad-hoc signed but not notarized, and Windows installers are unsigned. Verify downloads against `SHA256SUMS.txt` on the release page. The [v0.5.0 portable ZIPs](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.0) remain available. **Source and installer builds differ.** The guide and screenshots show the current Mac-tested source. The resizable folder sidebar, persistent field-path filter, single Follow File switch, native clipboard fix, and GitHub help button are not in the older v0.5.1 installers. No new installer has been published. All screenshots use synthetic data.

## Workflows

1. **Read JSONL or NDJSON.** Open a file or drill into a subfolder in the sidebar. Select a row to see the full record. Enter a JSON Pointer such as `/payload/id` to preview the value on matching rows only; details and export retain the full record. The field path stays in effect when switching files; clear it explicitly to stop filtering by path. Drag the sidebar divider to resize it, or double-click to reset. You can also search content or filter parsing errors. Turn on Follow File to track new records, or turn it off to pause. Go to Line uses the physical line number, retains the field path and clears text and status filters on success, and pauses following so the selected record stays in view. A blank line or a line that does not match the field path is not selected. Try filtering by `/http/status` and jumping to line 172 in the [synthetic log](../examples/request-trace.ndjson).
2. **Analyze JSON.** Open or paste a document, or send a JSONL record from the reader. Validate, format, minify, sort keys, or inspect values with JSON Pointer. The workbench preserves number literals, including long integers and high-precision decimals.
3. **Compare JSON.** Paste or open two documents. Compare lists additions, removals, and changes by path; property order in an object does not count as a change.

![JSONL reader with a selected record and tree inspector](screenshots/reader.webp)

![Precision-preserving formatting in the JSON workbench](screenshots/analyzer.webp)

![Two JSON documents with a structural diff below](screenshots/compare.webp)

JSONL supports files up to 2 GiB and 10 million nonblank records. The first full-text search may scan the file. A single analysis document supports up to 16 MiB, 100,000 nodes, and 128 levels; filtered JSONL exports are limited to 128 MiB. The sidebar lists one folder level at a time; opening a subfolder does not pre-read its files. See the [large-file specification](../specs/004-large-files.md).

## Run from source

Use Node.js 24 and npm.

```sh
git clone https://github.com/songhaoyunjava-sudo/jsonl-studio.git
cd jsonl-studio
npm ci
npm run build
npm run desktop
```

Use `npm run dev` for the browser UI or `npm test` for tests. Use the desktop app for sustained file following. The **?** button opens the GitHub project in your default browser. Source is [MIT-licensed](../LICENSE).
