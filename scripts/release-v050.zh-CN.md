## v0.5.0 · 大文件与增量跟随

- JSONL 文件上限从 100 MiB 提升为 **2 GiB、最多 1,000 万条非空记录**。按字节建立索引，首屏先读，正文按需加载。
- 实时跟随仅索引新增部分。追加补全最后半行时会重新解析该行；截短、轮转或检测到改写时重建。首次全文搜索仍需扫描所有记录。
- 单个 JSON 文件从 2 MiB 提升为 **16 MiB**。后台解析、格式化和结构对比，保留数字原始精度。
- 详见 [规格与验证](https://github.com/songhaoyunjava-sudo/jsonl-studio/blob/v0.5.0/specs/004-large-files.md)。

### 下载

| 包 | 平台 |
| --- | --- |
| JSONL-Studio-0.5.0-macOS-arm64.zip | Apple 芯片（M 系列） |
| JSONL-Studio-0.5.0-macOS-x64.zip | Intel Mac |
| JSONL-Studio-0.5.0-Windows-x64.zip | Windows x64 |
| SHA256SUMS.txt | ZIP 校验值 |

完整解压 ZIP，再打开 `JSONL Studio.app` 或 `JSONL Studio.exe`。Mac 版仅临时签名，未获 Apple 公证；Windows 版未签名。打包时检查了架构和应用文件，尚未在 Mac/Windows 真机完成启动与连续日志写入测试。若系统拦截，请保留安全设置，可从源码运行。
