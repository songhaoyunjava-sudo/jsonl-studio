# JSONL Studio · 开发历史

当前功能、上限和运行方式请读 [项目介绍](../README.md)。以下区分当前版本与早期 MVP 记录。

## v0.5.2 · macOS 和 Windows x64

[macOS v0.5.2 发布页](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.2)提供 Apple 芯片和 Intel 两种 DMG。阅读器合并为单一视图，可跨文件保留字段路径，拖动文件侧栏，并用「跟随文件」开关查看追加记录。桌面复制使用原生剪贴板；右上角「？」打开项目页。随后在同一 [v0.5.2 发布页](https://github.com/songhaoyunjava-sudo/jsonl-studio/releases/tag/v0.5.2)补发 Windows x64 EXE，使用与 Mac 相同的版本源码。

## Electron MVP

一个本地优先的 JSONL 阅读器。Electron + Vue 3 + Element Plus。先写规格，再实现与测试，规格见 `../specs/001-mvp.md`。

## 运行
需要 Node.js 22+。在项目目录运行：

```sh
npm ci
npm test
npm run build
npm run desktop
```

网页开发预览：`npm run dev`。部署版本与 Electron 使用同一 renderer；网页链接不是桌面安装包。

## MVP
- 打开或拖入 JSONL/NDJSON，本地 Worker 流式解析，不上传文件。
- 保留物理行号，跳过空行，支持 BOM、CRLF、Unicode 与 JSON 基础类型。
- 非法记录独立呈现，显示具体解析错误。
- 内容搜索、有效/异常筛选，每页 100 行，树形折叠、格式化、原始视图。
- 复制当前记录，导出筛选后的原始 JSONL；Cmd/Ctrl+O 打开，Cmd/Ctrl+F 搜索，上下箭头切换当前页记录。
- 文件读取可取消；重新打开文件会终止旧 Worker。

## 边界
最大文件 100 MiB；单行最多 2,097,152 个 UTF-16 code units。整个文件的原始记录仍会保存在 Worker 内存中，因此不是无限大文件方案。嵌套结构在详情中按需展开；极深结构与超大单条记录没有专项压力测试。JSON 数字遵循 JavaScript 精度，原始视图及导出保留原文本。

Electron 禁止 Node integration，启用 contextIsolation 和 sandbox，阻止新窗口和导航。MVP 不提供编辑、云同步、自动更新或签名安装包。

## 验证记录
- 9/9 Node 测试通过：BOM/CRLF、Unicode 跨块、空行与物理行号、异常容错、JSON 基础类型、搜索/状态筛选、空文件、大小限制。
- Vite production build 通过。Element Plus 全量使用产生约 1.03 MB JS（gzip 338 KB），构建有 bundle size 提示，不是构建错误。
- Chromium 浏览器实测：示例 130 条中 128 有效、2 异常；异常过滤、跨页搜索、空结果、重新加载示例、分页、树节点折叠、原始视图与筛选导出正常。导出的单条记录文本已检查。
- Node 24 环境的合成基准：100,000 行 / 7,913,889 bytes，解析 343 ms，单次搜索 102 ms。非用户设备性能承诺。
- 未完成 macOS/Windows 原生运行验证、安装包签名、真实超大文件验证。拖放、剪贴板权限及读取取消尚未做端到端测试。

## v0.2 · 日志与 AI 对话
- 顶部可切换实时日志、AI 对话和通用 JSON，共用搜索、分页与原始数据。
- 日志识别 timestamp/time/ts、level/severity、message/msg/event。点击「选择跟随文件」授权一个文件，每 2 秒检查变化；暂停后可浏览历史，继续时跳到最新匹配记录。「运行日志演示」是明确标记的模拟数据。
- Chrome/Edge 等支持 File System Access 的浏览器可跟随文件；不支持或受嵌入策略限制时仍能普通打开。Electron 使用原生文件选择器及受限 preload 桥，不暴露任意路径读取。
- AI 模式识别 role/content、messages 数组、message 封装、文本块、工具调用及结果。未知块保留为 JSON 文本；没有识别到对话的行自动退回完整 JSON。不会执行工具调用、HTML 或加载外部图片。
- 跟随是对变化文件重新读取快照，不是增量 tail 索引。100 MiB 上限不变，半写入 JSON 行可能暂时显示异常，下一次完整快照会重新解析。暂停不取消已经发出的读取。文件原地截短/改写按 size/mtime 识别；浏览器句柄失效、路径轮换、同大小同 mtime 修改需重新选择文件。

### v0.2 验证
- 15/15 Node 测试通过，新增日志别名、消息封装、工具关联、未知块保留及文件快照变化测试。
- Electron 主进程与 preload 的 Node 语法检查通过；尚未验证 Windows/macOS 原生运行、真实文件轮询和安装包签名。
- 浏览器已验证 AI 示例 5 条（4 有效、1 异常）、角色/工具卡片、未知结构回退和原始视图；日志模拟、暂停/恢复及来源替换见最终 QA 记录。
- 浏览器 QA 最终：模拟日志自动增长并选中最新行；暂停后条数保持 5 条且可选第 1 条；恢复后增长到 6 条并选中第 6 条；从运行日志加载 AI 示例后跟随停止。AI 示例、原始回退及桌面宽度布局经过实际检查。真实文件增长/截短的端到端验证未完成。

## v0.3 · JSON 分析工作台
左侧「JSON 分析」可粘贴或打开 JSON。日志详情的「分析此行」带入原始文本，切回保留阅读状态。工作台提供校验行列、格式化／压缩／按键排序、结构树、JSON Pointer 提取、复制／下载及双文档结构对比。此工作台保留所有数字原始字面量；原阅读器的常规格式化仍使用 JavaScript Number。比较按对象键或数组下标进行，数字写法不同会列为差异；含重复键的文档只允许查看或格式化，不能结构比较。见 `../specs/002-json-analysis.md`。
