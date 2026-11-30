<p align="center">
  <img src="public/brand/jsonl-studio.png" alt="JSONL Studio Logo" width="104" height="104">
</p>

<h1 align="center">JSONL Studio</h1>

<p align="center">不用写脚本，在大文件里定位一条记录，读清楚并带走结果。</p>

<p align="center">
  <a href="https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.1">下载桌面版</a> ·
  <a href="docs/README.en.md">English</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a>
</p>

JSONL Studio 是一个本地运行的 JSONL 阅读器和 JSON 分析工具。它适合排查日志、检查 API 响应、阅读 AI 对话数据、比较两份 JSON。文件内容不会上传；原文件不会被修改。

## 下载与安装

从 [v0.5.1 预发行版 → Assets](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.1) 下载对应的安装包：

| 系统 | 下载哪个包 | 如何安装 |
| --- | --- | --- |
| Apple 芯片 Mac（M 系列） | `JSONL-Studio-0.5.1-macOS-arm64.dmg` | 打开 DMG，将应用拖入「应用程序」 |
| Intel Mac | `JSONL-Studio-0.5.1-macOS-x64.dmg` | 打开 DMG，将应用拖入「应用程序」 |
| Windows x64 | `JSONL-Studio-0.5.1-Windows-x64-Setup.exe` | 运行安装程序，再从开始菜单打开 |

Mac 版只有临时签名、未经 Apple 公证，Windows 安装包未签名，系统可能提示或拦截。用发布页的 `SHA256SUMS.txt` 核对下载文件；如果组织策略不允许安装，请使用下方源码运行方式。

目录下钻、可点击的记录切换和字段路径筛选属于最新源码，未包含在 v0.5.1 安装包中。旧版 [v0.5.0 ZIP 便携包](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.0) 继续保留。下方功能截图使用合成数据。

## 使用说明

### 1. 找到要看的 JSONL 记录

打开或拖入 `.jsonl` 或 `.ndjson` 文件。左边是记录列表，右边是树形、格式化或原始内容；可以全文搜索、筛选解析异常，并导出筛选后的 JSONL。

- **打开文件夹**：左侧列出当前层的子文件夹及 JSONL、NDJSON 和 JSON 文件。点子文件夹进入，点左箭头返回上一级；点文件才会读取。切回 JSONL 时会恢复该文件的筛选和阅读位置。
- **按原始行号跳转**：在工具栏输入行号，点「跳转」。找到该行后，清除筛选并暂停日志跟随，定位到这一页；空白行不会被当成记录。
- **切换记录**：点击记录列表右上角的上、下箭头，或按 ↑ / ↓，可以跨页切换。
- **字段路径筛选**：预览默认显示全部记录。输入 JSON Pointer（例如 `/payload/id`）后只保留包含该字段的有效记录，并在列表中预览字段值。右侧仍显示完整记录；导出保留完整原始行。点筛选旁的「全部」可清除路径。
- **跟随日志**：在「实时日志」里选择「跟随文件」。追加内容会增量索引；截断、轮转或检测到原文件改写时重建索引。暂停后可继续。

试用 [合成日志](examples/request-trace.ndjson)：筛选「异常」可看到两处解析错误；在新版中跳到 **172** 行，可定位到一条 HTTP 504 记录。

![JSONL 阅读器：跳转到第 172 行，右侧打开树形详情](docs/screenshots/reader.webp)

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
| JSON 分析 | 单文件最大 16 MiB；最多 100,000 个节点、128 层 |
| 文件夹 | 按需进入子文件夹，只列当前层，不预读文件、不跨目录全文搜索 |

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

遇到问题欢迎提 [Issue](https://github.com/songhaoyunjava-sudo/jsonl-studio/issues)。请提供版本、系统和可公开的最小复现样例，不要附带生产日志、凭据或个人数据。

源码使用 [MIT License](LICENSE)；第三方依赖各自适用其许可证。
