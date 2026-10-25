# LosslessCut 个人版

个人自用的 LosslessCut 定制构建，基座为上游 `mifi/lossless-cut` **3.70.1**（GPL-2.0-only）。

本项目**不是** LosslessCut 官方版本，也不对外分发；界面与交互按个人剪片习惯改造。

## 改了什么

- 整体界面改成 Obsidian 风格：无边框窗口、左侧栏/文件树、标签页、右栏页签、底栏收口
- 中文优先，只保留 `en`、`简体中文`、`繁體中文`
- 本地目录树（递归、图片、重命名、拖拽、多选、回收站、`.llc` 工程文件）
- 无损剪切/Remux/合并/图片查看/导出设置式子页等自用流程
- 已与上游断连：没有 remote、没有自动更新、没有 What's new、没有 mifi 配置拉取

详细改动和决策见 `CUSTOM.md`，项目文档在 Obsidian：
`D:\02.Areas\ObsidianVaults\梦生的软件测试库\梦生的本地文档库\1.🚀短期项目 (Projects)\开源LosslessCut定制\00.索引-分层读取.md`

## 环境

- Node **22.16.0**
- 项目自带 Yarn **4.18.0**：使用 `node .yarn/releases/yarn-4.18.0.cjs`，不要用全局 yarn
- FFmpeg **8.x** 放在 `ffmpeg/win32-x64/lib/`（dev 模式只认这个目录）

## 开发

```powershell
# 推荐：双击 LosslessCut-dev.vbs（无控制台窗口）
# 或手动：
node .yarn/releases/yarn-4.18.0.cjs dev
```

- dev server：`127.0.0.1:3001`
- 日志：`_logs/dev.out.log`、`_logs/dev.err.log`；应用日志：`app.log`
- FFmpeg 自检成功的标志：日志里出现 `ffmpeg -f lavfi -i nullsrc=...` 和 `ffprobe ... -show_program_version`

如果 `ffmpeg/win32-x64/lib/` 缺失：

```powershell
node .yarn/releases/yarn-4.18.0.cjs download-ffmpeg-win32-x64
```

注意：这个脚本仍指向上游作者维护的 FFmpeg 构建；只在准备开发环境时手动运行，应用运行时不联网。

## 构建

```powershell
node .yarn/releases/yarn-4.18.0.cjs build
node .yarn/releases/yarn-4.18.0.cjs pack-win
```

成品在 `dist\win-unpacked\LosslessCut.exe`。只打 Windows，不再维护 mac/linux/商店配置。

## 配置与数据

- 配置：`%APPDATA%\LosslessCut\config.json`
- 缓存/日志：`%APPDATA%\LosslessCut\`
- 因为显示名仍是 `LosslessCut`，配置目录和旧版保持一致，不需要迁移

## 验证

```powershell
node node_modules/eslint/bin/eslint.js --ext '.ts' --ext '.tsx' <改动文件>
node _tools/check-imports.mjs
node .yarn/releases/yarn-4.18.0.cjs test run
```

`tsc` 在本机不可靠，不作为唯一闸门。UI 尺寸/颜色以 Obsidian CDP 实测为准，不以 CSS/记忆猜值。

## 许可证与归属

- 本项目基于 [mifi/lossless-cut](https://github.com/mifi/lossless-cut)，原项目 **GPL-2.0-only**
- `LICENSE` 原样保留；源码中的上游版权与历史注释保留
- LosslessCut 名称、图标与官网视觉归原作者所有；本项目仅自用，不对外分发
- 如将来分发，必须继续以 GPL-2.0 提供源码，并更换名称/图标、注明「基于 mifi/lossless-cut 修改」
