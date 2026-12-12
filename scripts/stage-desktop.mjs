import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const target = 'package-app';
const source = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const electron = lock.packages['node_modules/electron']?.version;
if (!electron || source.optionalDependencies?.electron !== electron)
  throw new Error('Electron must match the exact application lockfile version');
await mkdir(target);
for (const file of ['dist', 'electron', 'LICENSE'])
  await cp(file, join(target, file), { recursive: true });
await mkdir(join(target, 'brand-build'));
await cp('dist/brand/jsonl-studio.png', join(target, 'brand-build', 'jsonl-studio.png'));
await cp('scripts/desktop-open-with.nsh', join(target, 'brand-build', 'installer.nsh'));
await writeFile(join(target, 'package.json'), JSON.stringify({
  name: source.name, version: source.version, description: 'Local JSONL reader and JSON workbench',
  author: 'JSONL Studio contributors', license: 'MIT', private: true,
  type: source.type, main: source.main, devDependencies: { electron }
}, null, 2) + '\n');
