const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2);
export function logInfo(value) {
  if (!object(value)) return null;
  const message = value.message ?? value.msg ?? value.event;
  const level = value.level ?? value.severity ?? value.loglevel;
  const timestamp = value.timestamp ?? value.time ?? value.ts ?? value['@timestamp'];
  if (message === undefined && level === undefined && timestamp === undefined) return null;
  return { message: text(message), level: text(level || 'INFO').toUpperCase(), timestamp: text(timestamp) };
}
export function conversationMessages(value) {
  const candidates = Array.isArray(value?.messages) ? value.messages : object(value?.message) ? [value.message] : [value];
  const recognized = candidates.some(m => object(m) && typeof m.role === 'string');
  if (!recognized) return [];
  return candidates.map(m => {
    if (!object(m) || typeof m.role !== 'string') return {role:'unknown',parts:[{label:'原始消息',text:text(m)}]};
    const parts = [];
    if (Array.isArray(m.content)) {
      for (const block of m.content) {
        if (object(block) && ['text','input_text','output_text'].includes(block.type) && typeof block.text === 'string') parts.push({label:'文本',text:block.text});
        else if (object(block) && block.type === 'tool_use') parts.push({label:`工具调用 · ${text(block.name)}`,text:text(block)});
        else if (object(block) && block.type === 'tool_result') parts.push({label:'工具结果',text:text(block)});
        else parts.push({label:'内容块 · 原始数据',text:text(block)});
      }
    } else if (m.content !== undefined) parts.push({label:'内容',text:text(m.content)});
    if (Array.isArray(m.tool_calls)) for (const call of m.tool_calls) parts.push({label:`工具调用 · ${text(call?.function?.name ?? call?.name)}`,text:text(call)});
    if (m.function_call) parts.push({label:'函数调用',text:text(m.function_call)});
    if (!parts.length) parts.push({label:'消息 · 原始数据',text:text(m)});
    return {role:m.role,name:text(m.name),toolCallId:text(m.tool_call_id),parts};
  });
}
export function snapshotChanged(previous, file) {
  return !previous || previous.size !== file.size || previous.lastModified !== file.lastModified;
}
