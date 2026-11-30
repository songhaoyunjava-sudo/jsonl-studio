# JSONL Studio

一个本地优先的 JSONL 阅读器和 JSON 分析工作台。用它定位错误记录、检查 API 响应、对比结构，或阅读受支持的 AI 对话数据。Electron + Vue 3 + Element Plus，文件内容不上传。

[English](docs/README.en.md) · [阅读器规格](specs/001-mvp.md) · [分析工作台规格](specs/002-json-analysis.md)

## 快速开始

需要 Node.js 24 和 npm。在仓库根目录运行：

```sh
npm ci
npm run build
npm run desktop
```

只想试网页界面，运行 `npm run dev`。按终端提示打开地址。运行测试用 `npm test`。

## 能做什么

- **JSONL 阅读**：按文件原始行号浏览；搜索、筛选解析异常、查看树形和原始文本、导出筛选结果。
- **日志与 AI 视图**：日志可以暂停和继续跟随；识别受支持的消息与工具调用格式。不识别的内容可从原始视图查看，不重建分散在不同记录中的完整会话。
- **JSON 分析**：粘贴、打开 JSON 或从 JSONL 记录带入；支持校验到行列、格式化、压缩、按键排序、JSON Pointer 提取与结构对比。分析工作台保留数值的原始写法，包括长整数与高精度小数。

可先打开 [合成 JSONL 示例](examples/sample.jsonl) 或 [JSON 示例](examples/sample.json)。

## 当前边界

JSONL 上限 2 GiB、最多 1,000 万条非空记录，采用字节偏移索引和按需读取；单个分析 JSON 文件上限 16 MiB。追加日志只增量索引；截断、轮转或检测到改写时重建。阅读器的普通格式化视图使用 JavaScript 数值精度，需要精确保留时请用原始视图或分析工作台。Windows 真机启动、真实日志轮转和签名发行包尚未验证。

欢迎提交 Issue 或 PR，见[贡献指南](CONTRIBUTING.md)。复现问题时，请提供版本、系统、操作步骤以及可公开的最小样例，不要附带生产日志、凭据或个人数据。

源码以 [MIT License](LICENSE) 发布；第三方依赖各自适用其许可证。

## v0.4 · 文件夹工作区

打开文件夹后，侧栏列出当前层的 JSONL、NDJSON 和 JSON；点选才读取。切回 JSONL 会恢复搜索、筛选、页码和原始行号。内置「试用示例文件夹」可直接体验。界面按 [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) 的信息层级、阅读对比和键盘焦点原则重新整理。详见[文件夹工作区规格](specs/003-folder-workspace.md)。

## v0.5 · 大文件与增量跟随

大日志后台按块建立字节偏移索引，首屏先显示，首次全文搜索仍需扫描。单行超过 2 MiB 会隔离为异常，不影响后续行；单次筛选导出最多 128 MiB。独立 JSON 分析在 Worker 处理并保留数字精度，单文档最多 100,000 节点和 128 层。详见[大文件规格与实测](specs/004-large-files.md)。
