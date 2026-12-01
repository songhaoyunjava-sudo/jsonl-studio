## macOS 安装

- Apple 芯片（M 系列）：`JSONL-Studio-0.5.2-macOS-arm64.dmg`
- Intel：`JSONL-Studio-0.5.2-macOS-x64.dmg`

打开 DMG，把应用拖到「应用程序」。可用 `SHA256SUMS.txt` 核对下载文件。应用为临时签名，未经 Apple 公证，系统可能拦截；若环境不允许安装，可按 README 从源码运行。

## 本版变化

- 按层浏览文件夹，侧栏可拖宽，长文件名自动换行。
- 字段路径筛选跨文件保留，列表直接显示内容或字段值，不再加 `object` 等类型标签。
- 合并三个阅读模式，只保留「跟随文件」开关；关闭可暂停，再开启可继续。
- 修复桌面版复制权限错误；右上角「？」在默认浏览器打开项目页。[使用说明和功能截图](https://github.com/songhaoyunjava-sudo/jsonl-studio#使用说明)可在项目主页查看。

## Windows x64 安装

运行 `JSONL-Studio-0.5.2-Windows-x64-Setup.exe`，再从开始菜单打开。可用 `SHA256SUMS-Windows-x64.txt` 核对安装包。安装包未签名，系统可能提示或拦截。
