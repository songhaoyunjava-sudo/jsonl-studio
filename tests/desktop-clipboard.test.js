import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const entry = name => readFileSync(new URL('../electron/' + name, import.meta.url), 'utf8');

test('desktop copy bridge writes plain text and rejects untrusted frames and invalid input', async () => {
  const handlers = new Map();
  const writes = [], opened = [];
  let bridge;
  let fail = false;
  let ready;
  const mainFrame = {};
  const sender = {mainFrame};
  const event = {sender, senderFrame: mainFrame};
  const electron = {
    app: {requestSingleInstanceLock:()=>true,whenReady: () => ({then: start => { ready = start; }}), on() {}},
    BrowserWindow: class {
      static fromWebContents(contents) { return contents === sender ? this.prototype : null; }
      webContents = {on() {}, setWindowOpenHandler() {}};
      on() {}
      loadFile() {}
    },
    session: {defaultSession: {setPermissionRequestHandler() {}}},
    ipcMain: {handle: (channel, handler) => handlers.set(channel, handler)},
    shell: {async openExternal(url) { opened.push(url); }},
    clipboard: {async writeText(value) {
      await Promise.resolve();
      if (fail) throw new Error('clipboard offline');
      writes.push(value);
    }},
    contextBridge: {exposeInMainWorld(name, api) {
      assert.equal(name, 'jsonlDesktop');
      bridge = api;
    }},
    ipcRenderer: {invoke: (channel, value) => handlers.get(channel)(event, value)}
  };
  const require = id => {
    if (id === 'electron') return electron;
    if (id === 'node:path') return path;
    if (id === './file-source.cjs') return {FileSources: class {}};
    if (id === './folder.cjs'||id === './file-types.mjs'||id === './os-open.cjs') return {};
    throw new Error('Unexpected import: ' + id);
  };
  runInNewContext(entry('main.cjs'), {require, __dirname: '/app/electron'});
  ready();
  runInNewContext(entry('preload.cjs'), {require});
  const value = '{ "金额": 9007199254740993 }\n';
  await bridge.openProjectInfo('https://example.invalid');
  const openProjectInfo = handlers.get('jsonl:open-project-info');
  await assert.rejects(openProjectInfo({sender, senderFrame: {}}, 'https://example.invalid'), /不允许的来源/);
  assert.deepEqual(opened, ['https://github.com/songhaoyunjava-sudo/jsonl-studio']);
  await bridge.copyText(value);
  const copy = handlers.get('jsonl:copy-text');
  await assert.rejects(copy({sender, senderFrame: {}}, value), /不允许的来源/);
  await assert.rejects(copy({sender: {mainFrame}, senderFrame: mainFrame}, value), /不允许的来源/);
  await assert.rejects(bridge.copyText({text: value}), /文本无效/);
  await assert.rejects(bridge.copyText('a'.repeat(16*1024*1024 + 1)), /大小限制/);
  fail = true;
  await assert.rejects(bridge.copyText(value), /clipboard offline/);
  assert.deepEqual(writes, [value]);
});
