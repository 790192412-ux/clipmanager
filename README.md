# ClipManager（剪辑素材管理器）

本地剪辑素材库（个人项目），基座为上游 `mifi/lossless-cut` **3.70.1**（GPL-2.0-only）。

核心不是“再做一个剪辑器”，而是：

> 以本地素材库为中心，管理文件夹/路径、浏览素材、片段预命名，再用无损剪切把需要的部分拿出来。

本项目**不是** LosslessCut 官方版本，以 **GPL-2.0-only** 开源。界面借鉴 Obsidian 的视觉，但**不依赖 Obsidian**；卸载 Obsidian 不影响使用。

## 现在能做什么

- 本地素材库：递归文件树、空文件夹、图片/视频/音频、拖拽移动、F2 重命名、多选、回收站、`fs.watch` 即时刷新
- 标签页 + 最近素材库 + 展开状态记忆
- 片段预命名、片段标签、导出文件名模板
- 无损剪切 / Remux / 合并 / 文件夹转换
- 图片查看器：缩放、平移、旋转
- 工程自动保存：`.clipmanager/<文件名>-proj.cmproj`
- 旧 `.llc` 工程只读兼容；新的保存一律写 `.cmproj`

## 下载与使用（绿色版）

- `pack-win` 的产物是**绿色 zip**：`dist\ClipManager-win-x64.zip`。解压到任意目录，双击 `ClipManager.exe` 就能用——**不安装进系统、不需要管理员权限**。
- **配置也跟包走**：exe 旁的 `portable.txt` 存在时，所有应用数据（配置、缓存、localStorage、会话、`app.log`）都写在 exe 同级的 `data\` 目录里，`%APPDATA%` 不留东西。移动/备份整个文件夹 = 连配置一起搬走。
- 首次启动会自动从旧的 `%APPDATA%\ClipManager\config.json` 复制一份配置过来（只复制一次，不覆盖 `data\config.json`）。
- 升级：用新 zip 解压覆盖旧目录即可，`data\` 会保留。**卸载/清理时注意**：删掉 zip 解压出来的目录 = 连配置、最近素材库、标签页一起删掉，要留着就先备份 `data\`。
- 包内自带 FFmpeg，解压即用、不用另装。许可与第三方声明在解压根目录：`LICENSE`、`NOTICE.md`、`licenses\`；源码与本项目许可见仓库 <https://github.com/790192412-ux/clipmanager>。

## 环境

- Node **22.16.0**
- 项目自带 Yarn **4.18.0**：`node .yarn/releases/yarn-4.18.0.cjs`
- FFmpeg **8.x** 放在 `ffmpeg/win32-x64/lib/`（dev 模式只认这里）

## 开发

```powershell
cd clipmanager

# 推荐：双击 ClipManager-dev.vbs（无控制台窗口）
# 或手动：
node .yarn/releases/yarn-4.18.0.cjs dev
```

- dev server：`127.0.0.1:3001`
- 日志：`_logs/dev.out.log`、`_logs/dev.err.log`；应用日志：`app.log`
- 正常启动的 FFmpeg 自检：`ffmpeg -f lavfi -i nullsrc=...` 和 `ffprobe ... -show_program_version`

如果 FFmpeg 缺失：

```powershell
node .yarn/releases/yarn-4.18.0.cjs download-ffmpeg-win32-x64
```

这个脚本仍指向上游 FFmpeg 构建，只在准备开发环境时手动运行；应用运行时不联网。

## 构建

```powershell
node .yarn/releases/yarn-4.18.0.cjs build
node .yarn/releases/yarn-4.18.0.cjs pack-win
```

成品：`dist\win-unpacked\ClipManager.exe`（约 1GB，不用时可删 `dist` 再重建）。

## 配置迁移

- 旧版：`%APPDATA%\LosslessCut`
- 新版：绿色 zip（exe 旁有 `portable.txt`）→ `<解压目录>\data`；没有 `portable.txt` 的构建 → `%APPDATA%\ClipManager`
- 首次启动会自动复制旧 `config.json`、`Local Storage`、`Session Storage`（最近素材库、标签页、文件树展开状态）
- dev 与打包版的 localStorage 按 origin 分开；如果某一侧看不到最近素材库/标签页，重新打开一次文件夹即可
- 旧目录保留作回滚；确认新版正常后可手动删
- 如果自动迁移失败：关掉旧版，手动把 `config.json` 和 `Local Storage` 复制到 `%APPDATA%\ClipManager`

## 工程文件

- 新格式：`.cmproj`
- 新自动保存目录：`.clipmanager`
- 旧 `.llc` / `.losslesscut`：只读兼容，不再写入
- 文件关联同时注册 `.cmproj` 和 `.llc`（旧工程仍可双击打开）

## 文档

完整的设计/开发记录在作者本地的 Obsidian 库中（**不在本仓库内**）；仓库内只保留 `README.md`、`CUSTOM.md`、`NOTICE.md`、`AGENTS.md`。

Obsidian 只是文档/设计参考，不是运行时依赖。

## 验证

```powershell
node node_modules/eslint/bin/eslint.js --ext '.ts' --ext '.tsx' <改动文件>
node _tools/check-imports.mjs
node .yarn/releases/yarn-4.18.0.cjs test run
```

`tsc` 在本机不可靠，不作为唯一闸门。

## 许可证与归属

本项目以 **GPL-2.0-only** 开源，源码：<https://github.com/790192412-ux/clipmanager>

- 基于 [mifi/lossless-cut](https://github.com/mifi/lossless-cut)，原项目 **GPL-2.0-only**
- `LICENSE` 原样保留；源码中的上游版权与历史注释保留；版权与第三方组件见 `NOTICE.md`
- LosslessCut 名称、原始图标与官网视觉归原作者所有；本项目使用自己的名称与图标
- 任何人分发本项目二进制时须：① 提供对应源码；② 保留版权与许可证声明；③ 注明「基于 mifi/lossless-cut 修改」
