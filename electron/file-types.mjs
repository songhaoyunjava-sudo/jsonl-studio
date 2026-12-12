// Shared by Electron and the browser. Rotated archives ending in .gz are not read directly.
const LOG = /\.(jsonl|ndjson|log|txt)(?:[.-]\d+(?:-\d{2}-\d{2})?(?:\.\d+)?)?$/i;
export const LOG_EXTENSIONS = ['jsonl','ndjson','log','txt'];
export const DOCUMENT_EXTENSIONS = ['json',...LOG_EXTENSIONS];
export function fileKind(name) {
 if (typeof name!=='string') return null;
 if (/\.json$/i.test(name)) return 'json';
 return LOG.exec(name)?.[1].toLowerCase()??null;
}
export const UNSUPPORTED_DOCUMENT = '不支持此文件类型。请选择 JSON 或逐行 JSON 日志（JSONL、NDJSON、LOG、TXT；压缩日志请先解压）';
