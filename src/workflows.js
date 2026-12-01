const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2);
export function logInfo(value) {
  if (!object(value)) return null;
  const message = value.message ?? value.msg ?? value.event;
  const level = value.level ?? value.severity ?? value.loglevel;
  const timestamp = value.timestamp ?? value.time ?? value.ts ?? value['@timestamp'];
  if (message === undefined && level === undefined && timestamp === undefined) return null;
  return { message: text(message), level: text(level).trim().toUpperCase(), timestamp: text(timestamp) };
}
export function snapshotChanged(previous, file) {
  return !previous || previous.size !== file.size || previous.lastModified !== file.lastModified;
}
