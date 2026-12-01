<p align="center"><img src="../public/brand/jsonl-studio.png" alt="JSONL Studio logo" width="96" height="96"></p>

# JSONL Studio

An open-source JSONL and NDJSON reader for troubleshooting local logs. Search across a file, preview a specific field, and jump to the original line. The JSON workbench validates, formats, and compares documents. Files are processed on your device without uploading or modifying the originals.

[中文](../README.md) · [Download macOS v0.5.2](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.2) · [Contributing](../CONTRIBUTING.md)

## Download

**macOS v0.5.2 is the current Mac prerelease.** Windows x64 remains on v0.5.1.

- **[macOS v0.5.2](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.2)**: [Apple silicon DMG](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/download/v0.5.2/JSONL-Studio-0.5.2-macOS-arm64.dmg) or [Intel DMG](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/download/v0.5.2/JSONL-Studio-0.5.2-macOS-x64.dmg). Open the DMG and drag the app to Applications.
- **[Windows x64 v0.5.1](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.1)**: [Download the EXE installer](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/download/v0.5.1/JSONL-Studio-0.5.1-Windows-x64-Setup.exe), run it, and open the app from Start.

The Mac app is ad-hoc signed but not notarized, and Windows installers are unsigned. Verify downloads against `SHA256SUMS.txt` on the release page. The [v0.5.0 portable ZIPs](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.0) remain available. **The guide and screenshots apply to macOS v0.5.2 and current source.** The Windows v0.5.1 installer does not include the resizable folder sidebar, persistent field-path filter, single Follow File switch, native clipboard fix, or GitHub help button. All screenshots use synthetic data.

## Workflows

1. **Read JSONL or NDJSON.** Open a file or drill into a subfolder in the sidebar. Select a row to see the full record. Enter a JSON Pointer such as `/payload/id` to preview the value on matching rows only; details and export retain the full record. The field path stays in effect when switching files; clear it explicitly to stop filtering by path. Drag the sidebar divider to resize it, or double-click to reset. You can also search content or filter parsing errors. Turn on Follow File to track new records, or turn it off to pause. Go to Line uses the physical line number, retains the field path and clears text and status filters on success, and pauses following so the selected record stays in view. A blank line or a line that does not match the field path is not selected. Try the [synthetic log](../examples/request-trace.ndjson): search for `upstream timeout`, then filter by `/http/status` to preview the 504 status. Select line 172 to read the full request. The field path checks whether the field exists, not whether it equals 504.
2. **Analyze JSON.** Open or paste a document, or send a JSONL record from the reader. Validate, format, minify, sort keys, or inspect values with JSON Pointer. The workbench preserves number literals, including long integers and high-precision decimals.
3. **Compare JSON.** Paste or open two documents. Compare lists additions, removals, and changes by path; property order in an object does not count as a change.

![JSONL reader with a selected record and tree inspector](screenshots/reader.webp)

![Precision-preserving formatting in the JSON workbench](screenshots/analyzer.webp)

![Two JSON documents with a structural diff below](screenshots/compare.webp)

JSONL supports files up to 2 GiB and 10 million nonblank records. Rows over 2 MiB are marked as malformed and only previewed; later rows remain readable. The first full-text search may scan the file. A single analysis document supports up to 16 MiB per file (or 16 Mi UTF-16 code units when pasting), 100,000 nodes, and 128 levels. Filtered JSONL exports are limited to 128 MiB. The desktop sidebar lists up to 5,000 matching entries per folder level without pre-reading their contents. See the [large-file specification](../specs/004-large-files.md).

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
