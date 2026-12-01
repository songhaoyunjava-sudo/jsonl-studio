<p align="center">
  <img src="public/brand/jsonl-studio.png" alt="JSONL Studio Logo" width="104" height="104">
</p>

<h1 align="center">JSONL Studio</h1>

<p align="center">本地排查 JSONL 日志：搜索、筛选、定位原始行，再查看完整记录。</p>

<p align="center">
  <a href="https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.2">下载 macOS v0.5.2</a> ·
  <a href="docs/README.en.md">English</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a>
</p>

JSONL Studio 是开源的 JSONL / NDJSON 阅读器和 JSON 分析工具。你可以在多个日志文件间切换，按字段快速看值，也可以单独校验、格式化 API 响应或比较两份 JSON。文件在本机处理，不上传，也不修改原文件。

## 功能一览

- **读大文件**：打开 JSONL / NDJSON，按原始行号定位，全文搜索、筛选解析异常并导出原始记录。
- **在文件间排查**：按层浏览文件夹、拖动侧栏，切换文件时保留字段路径筛选。
- **看日志追加**：用「跟随文件」开关跟踪当前文件，随时暂停或恢复。
- **分析与比较 JSON**：校验、格式化、压缩、按键排序、结构树、JSON Pointer 和结构对比。分析与对比保留数字原有写法。

## 下载与安装

**当前 macOS 预发行版为 v0.5.2。** Windows x64 仍为 v0.5.1。按设备选择安装包：

| 系统 | 下载哪个包 | 如何安装 |
| --- | --- | --- |
| Apple 芯片 Mac（M 系列） | [下载 arm64 DMG](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/download/v0.5.2/JSONL-Studio-0.5.2-macOS-arm64.dmg) | 打开 DMG，将应用拖入「应用程序」 |
| Intel Mac | [下载 x64 DMG](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/download/v0.5.2/JSONL-Studio-0.5.2-macOS-x64.dmg) | 打开 DMG，将应用拖入「应用程序」 |
| Windows x64 | [下载 v0.5.1 EXE](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/download/v0.5.1/JSONL-Studio-0.5.1-Windows-x64-Setup.exe) | 运行安装程序，再从开始菜单打开 |

Mac 版只有临时签名、未经 Apple 公证，Windows 安装包未签名，系统可能提示或拦截。可在 [macOS 发布页](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.2) 或 [Windows 发布页](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.1) 下载 `SHA256SUMS.txt` 核对安装包。

**下文和截图适用于 macOS v0.5.2 和当前源码。** Windows 仍为 v0.5.1，不包含可调目录侧栏、跨文件字段路径、单一跟随开关、原生剪贴板修复和右上角「？」等新改动。旧版 [v0.5.0 ZIP 便携包](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.0) 继续保留。下方功能截图使用合成数据。

## 使用说明

### 1. 找到要看的 JSONL 记录

打开或拖入 `.jsonl` 或 `.ndjson` 文件。左边是记录列表，右边是树形、格式化或原始内容；可以全文搜索、筛选解析异常，并导出筛选后的 JSONL。

- **打开文件夹**：左侧列出当前层的子文件夹及 JSONL、NDJSON 和 JSON 文件。点子文件夹进入，点左箭头返回上一级；点文件才会读取。会记住各文件的关键词、状态筛选和阅读位置；更改字段路径后，切回其他文件会从第一页开始。
- **按原始行号跳转**：在工具栏输入行号，点「跳转」。保留字段路径，成功后清除关键词和状态筛选并暂停日志跟随；空白行或不符合字段路径的行不会跳转。
- **文件侧栏**：拖动右侧分隔线调整宽度，双击恢复默认；长文件名可换行。也可聚焦分隔线，再用左右方向键调整宽度。
- **查看记录**：直接点击列表中的记录，右侧显示完整内容。
- **字段路径筛选**：预览默认显示全部记录。输入 JSON Pointer（例如 `/http/status`）并点「筛选」，只保留包含该字段的有效记录，并在列表中预览字段值。右侧仍显示完整记录；导出保留完整原始行。切换文件也会保留路径，点「清除」才取消字段路径筛选。
- **跟随日志**：打开日志后开启右上角的「跟随文件」。追加内容会增量索引；截断、轮转或检测到原文件改写时重建索引。关掉即暂停，再打开可继续。

试用 [合成日志](examples/request-trace.ndjson)：先搜索 `upstream timeout` 找到超时记录，再筛选 `/http/status`，就能在列表里看到状态码 **504**。点击第 **172** 行，可查看完整请求。字段路径按「字段是否存在」筛选，不是按值等于 504 筛选。

![JSONL 阅读器：文件侧栏、字段值预览、跟随文件开关和第 172 行详情](docs/screenshots/reader.webp)

### 2. 分析单份 JSON

打开 JSON 文件、粘贴内容，或在阅读器点「分析此行」。可格式化、压缩、按键排序，或校验并查看出错行列。切换到「结构树」后，可展开节点、通过 JSON Pointer 定位并复制节点或路径。例如 `/payload/items/0/price` 指向第一件商品的价格。

分析工作台保留长整数和高精度小数的原始写法。若需要精确核对数字，不要依赖阅读器的普通格式化预览，改看「原始内容」或在工作台分析。

![JSON 分析：左侧输入，右侧输出，长整数和小数保持原始精度](docs/screenshots/analyzer.webp)

### 3. 比较两份 JSON

切换到「结构对比」，分别打开或粘贴两份 JSON，再点「比较 JSON」。结果按路径列出新增、删除和变更。对象键的顺序不算差异；数组按下标比较。

![结构对比：列出 JSON 路径与新增、删除、变更](docs/screenshots/compare.webp)

## 处理上限

| 项目 | 当前上限或行为 |
| --- | --- |
| JSONL | 2 GiB、最多 1,000 万条非空记录；后台按块建索引，首次全文搜索仍需扫描 |
| 单条 JSONL 记录 | 超过 2 MiB 会标为异常并仅显示预览，不影响后续记录 |
| 筛选导出 | 单次最多 128 MiB |
| JSON 分析 | 单文件最大 16 MiB；粘贴文本最多 16 Mi 个 UTF-16 代码单元；最多 100,000 个节点、128 层 |
| 文件夹 | 按需进入子文件夹，只列当前层；桌面端每层最多 5,000 个匹配项目，不预读文件、不跨目录全文搜索 |

## 从源码运行

需要 Node.js 24 和 npm：

```sh
git clone https://github.com/songhaoyunjava-sudo/jsonl-studio.git
cd jsonl-studio
npm ci
npm run build
npm run desktop
```

使用 `npm run dev` 试网页界面，`npm test` 运行测试。网页和桌面版的持续文件访问能力有所不同，长期跟随日志建议用桌面版。实现基于 Electron、Vue 3 和 Element Plus。更多细节见[大文件规格](specs/004-large-files.md)和[界面规格](specs/006-workbench-components.md)。

应用右上角的 **「？」** 会在默认浏览器中打开 GitHub 项目页。遇到问题欢迎提 [Issue](https://github.com/songhaoyunjava-sudo/jsonl-studio/issues)。请提供版本、系统和可公开的最小复现样例，不要附带生产日志、凭据或个人数据。

源码使用 [MIT License](LICENSE)；第三方依赖各自适用其许可证。
