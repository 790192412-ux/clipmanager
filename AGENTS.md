# AGENTS.md

个人自用的 ClipManager（剪辑素材管理器）。基座为 LosslessCut 3.70.1（GPL-2.0-only），已断连上游；不要把它当成上游仓库。

## 先读什么

开工前先读 Obsidian 索引，按 L2 路由定点读 L3，不要全量读文档：

`D:\02.Areas\ObsidianVaults\梦生的软件测试库\梦生的本地文档库\1.🚀短期项目 (Projects)\开源LosslessCut定制\00.索引-分层读取.md`

> 文档目录名保留为历史；ClipManager 不依赖 Obsidian，Obsidian 只是写文档/参考界面用的工具。

## 硬规则

1. **真值先行**：改尺寸/颜色前，先用 CDP 从 Obsidian 读 computed style；说不出「文件 + 行 + 原文」或「实测值」的标 `待核`。
2. **一次只动一个关注点**，一个 commit 只解决一件事。
3. **UI 改动必须成对截图**（改前/改后，同窗口大小、同滚动位置），放 `_shots/`。
4. **不碰 FFmpeg 执行链路和剪切参数语义**（会破坏「无损」这个前提）。
5. **文档没回填不算完成**；改完 Obsidian 文档后运行：
   `node "D:\02.Areas\ObsidianVaults\梦生的软件测试库\梦生的本地文档库\1.🚀短期项目 (Projects)\开源LosslessCut定制\相关文档\采集工具\build_index.mjs"`
6. **不要用 PowerShell 的 `Get-Content`/`Set-Content` 改源码**（PS 5.1 按 ANSI 读 UTF-8，会破坏中文和换行），用编辑工具。
7. **命令执行**：单条 ≤ 15 秒；禁止 `Sleep` 轮询；长任务后台 + 日志；GUI 进程不要 `-Wait`。
8. **截图/点按钮按 pid**，不要按窗口标题（dev 版与正式版同名）。

## 验证闸门

```powershell
# 改动的 TS/TSX（引号分开写，PowerShell 不分开会把逗号当数组分隔）
node node_modules/eslint/bin/eslint.js --ext '.ts' --ext '.tsx' <改动文件>

node _tools/check-imports.mjs

node .yarn/releases/yarn-4.18.0.cjs test run
node .yarn/releases/yarn-4.18.0.cjs build
```

- `tsc` 在本机不可靠（故意写类型错误也可能返回 0），不要拿它当唯一闸门。
- 历史 ESLint 债：`App.tsx` 2 项；Gate 只保证新文件 0 + 历史未新增。

## 开发与目录

- 仓库：`E:\02.Areas\AI-Tools\ClipManager-dev`
- 启动：双击 `ClipManager-dev.vbs`。VBS 会自动判断：main/preload 未变走 `dev:ui`（rendererOnly），变了走完整 `dev`；也可以手动 `node .yarn/releases/yarn-4.18.0.cjs dev` / `dev:ui`
- dev 端口 `127.0.0.1:3001`；日志 `_logs/dev.out.log` / `_logs/dev.err.log`；模式 `_logs/dev.mode.log`；应用日志 `app.log`
- 无 HMR 的快速预览：`node .yarn/releases/yarn-4.18.0.cjs preview:fast`（需先 `build`）
- FFmpeg 只认 `ffmpeg/win32-x64/lib/ffmpeg.exe`，不要删这个目录
- 自用组件：`src/renderer/src/custom/`
- UI 基础件：菜单用 `custom/LbMenu`（支持二级 submenu）；选择框用 `components/Select`（Electron 42 `base-select`）；原生 `title` 由 `custom/TitleTooltip` 统一接管；不要再新引原生 Electron 菜单
- CSS 分层：`tokens.css` → `obsidian-extra-tokens.css` → `lb.css` → `obsidian-ui.css` → `lb-overrides.css`；`swal-overrides.css` 在 `swal2.scss` 后
- 品牌常量：`src/common/brand.ts`（内部名 `ClipManager`，显示名 `剪辑素材管理器`）
- 工程格式：新 `.cmproj` / `.clipmanager`；旧 `.llc` / `.losslesscut` 只读兼容
- 探针工具：`_tools/`（`lc-cdp.mjs` 读本项目 DOM，`obs-probe-*.mjs` 读 Obsidian）
- 本项目 DOM：先以 `REMOTE_DEBUGGING_PORT=9222` 启动，然后
  `node _tools/lc-cdp.mjs "<表达式>"`
- 未压缩成品：`node .yarn/releases/yarn-4.18.0.cjs pack-dir`（离线；`electronDist` 复用本地 Electron，`signExecutable:false`）
- 启动基准：`_tools/bench-start.ps1 -Runs 3`；启动分段看 `app.log` 的 `App ready` / `Renderer ready` / `Renderer mark`

## 不该做的事

- 不要重新添加 `origin`/`upstream`，不要 merge/rebase 上游。
- 不要恢复自动更新、What's new、`losslesscut.mifi.no` 配置拉取、Help 外链。
- 不要恢复 `checkAppPath` / store 遥测 / MAS 分支。
- 不要提交 `node_modules/`、`ffmpeg/`、`dist/`、`out/`、`_logs/`、`_shots/`。
- 不要在未经要求时 commit/push。

## 许可证

基座为 mifi/lossless-cut（GPL-2.0-only）。保留 `LICENSE`、上游版权声明和源码中的历史注释；本项目仅自用，不对外分发。
