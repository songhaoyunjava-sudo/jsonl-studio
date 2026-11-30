<p align="center">
  <img src="public/brand/jsonl-studio.png" alt="JSONL Studio Logo" width="104" height="104">
</p>

<h1 align="center">JSONL Studio</h1>

<p align="center">不用写脚本，在大文件里定位一条记录，读清楚并带走结果。</p>

<p align="center">
  <a href="https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.0">下载桌面版</a> ·
  <a href="docs/README.en.md">English</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a>
</p>

JSONL Studio 是一个本地运行的 JSONL 阅读器和 JSON 分析工具。它适合排查日志、检查 API 响应、阅读 AI 对话数据、比较两份 JSON。文件内容不会上传；原文件不会被修改。

> **关于版本：** GitHub 提供的桌面安装包是 **v0.5.0 预发行版**。下方截图来自 `main` 分支，使用合成数据。新的浅色界面、Logo、空白启动和行号跳转已在源码中提供，尚未进入 v0.5.0 安装包。

## 下载与启动

去 [v0.5.0 Releases → Assets](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.0) 下载与你电脑对应的 ZIP：

| 系统 | 下载哪个包 | 如何启动 |
| --- | --- | --- |
| Apple 芯片 Mac（M 系列） | `JSONL-Studio-0.5.0-macOS-arm64.zip` | 解压后双击 `JSONL Studio.app` |
| Intel Mac | `JSONL-Studio-0.5.0-macOS-x64.zip` | 解压后双击 `JSONL Studio.app` |
| Windows x64 | `JSONL-Studio-0.5.0-Windows-x64.zip` | 解压整个文件夹，再双击 `JSONL Studio.exe` |

Mac 包没有通过 Apple 公证，Windows 包没有签名，系统可能拦截。可用同一发布页的 `SHA256SUMS.txt` 核对下载文件。若组织策略不允许这类应用，请使用下方源码运行方式。

## 使用说明

### 1. 找到要看的 JSONL 记录

打开或拖入 `.jsonl` 或 `.ndjson` 文件。左边是记录列表，右边是树形、格式化或原始内容；可以全文搜索、筛选解析异常，并导出筛选后的 JSONL。

- **打开文件夹**：左侧只列出当前层的 JSONL、NDJSON 和 JSON 文件；点哪份才读哪份。切回 JSONL 时会恢复该文件的筛选和阅读位置。
- **按原始行号跳转（`main`）**：在工具栏输入行号，点「跳转」。找到该行后，清除筛选并暂停日志跟随，定位到这一页；空白行不会被当成记录。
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
| 文件夹 | 只列当前层，不递归、不做跨文件全文搜索 |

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
