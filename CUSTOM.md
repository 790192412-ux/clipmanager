# 本 fork 改了什么

- 名称：**ClipManager（剪辑素材管理器）**
- 基座：`mifi/lossless-cut` **3.70.1**（上游 `master` 快照）
- 许可证：**GPL-2.0-only**，`LICENSE` 原样保留
- 状态：**已与上游断连**（无 remote、无 upstream 历史、无自动同步）
- 内部名/exe：`ClipManager`
- 显示名：`剪辑素材管理器`
- 包名/AppID：`clipmanager-personal` / `com.mengsheng.clipmanager`
- 版本：`0.2.0`
- 配置：`%APPDATA%\ClipManager`（旧 `%APPDATA%\LosslessCut` 自动迁移）
- 工程：新 `.cmproj` / `.clipmanager`；旧 `.llc` / `.losslesscut` 只读兼容

## 定位

不是通用 NLE，而是**本地剪辑素材库**：

- 文件夹/路径管理
- 素材浏览（树、图片、拖拽、多选、回收站、即时刷新）
- 片段预命名与标签
- 无损剪切 / Remux / 合并 / 文件夹转换

## 主要改动

| # | 改动 | 主要文件 | 为什么 |
| --- | --- | --- | --- |
| 1 | Obsidian 风格整体界面 | `src/renderer/src/custom/*`、`custom/*.css` | 贴合自己的剪片习惯 |
| 2 | 无边框窗口 / 标题栏 / 左侧 Ribbon / 文件树 / 标签页 | `custom/TitleBar.tsx`、`TabStrip.tsx`、`Ribbon.tsx`、`vault*.ts` | 减少窗口管理和找文件的操作 |
| 3 | 右栏三页统一 + 片段工具条 | `custom/RightPanelHeader.tsx`、`MainPanelHeader.tsx` | 面板切换更顺 |
| 4 | 导出弹窗改设置式子页 | `custom/ExportDialog.tsx`、`ExportAdvancedSettings.tsx` | 导出选项和设置页一致 |
| 5 | 目录树文件管理 | `custom/vaultFs.ts`、`VaultManager.tsx` | 新建/移动/重命名/回收站/多选 |
| 6 | 合并、Remux、文件夹转换、图片查看 | `custom/RemuxDialog.tsx`、`ImageViewer.tsx` 等 | 自用流程收口 |
| 7 | 只保留 en / 简体 / 繁体 | `src/common/i18n.ts`、`locales/` | 减少体积和语言干扰 |
| 8 | 删除上游联网/发布链路 | `updateChecker`、`WhatsNew`、`mifi.ts`、Help 外链 | 纯本地个人项目 |
| 9 | 清理 store/遥测残留 | `checkAppPath`、`mustDisallowVob`、`isStoreBuild`、`ky` | 去掉隐藏上报和无效分支 |
| 10 | 更名 ClipManager + 新图标 | `src/common/brand.ts`、`icon.svg`、`package.json` | 从“LosslessCut 定制”转为素材管理器 |
| 11 | 新工程格式 | `edlStore.ts`、`useSegmentsAutoSave.ts` | `.cmproj` / `.clipmanager` |
| 12 | 用户数据迁移 | `configStore.ts` | 旧设置/最近素材库/标签页不丢 |

## 维护约定

- 不再 `git fetch`/`rebase` 上游。若确实需要某个上游修复：
  1. 在**仓库外**另 clone 一份上游；
  2. 用 `git show <commit>` 或 `git format-patch` 取出补丁；
  3. 人工 review 后 `git apply` 到本项目；
  4. 不要把 upstream remote 加回本项目。
- 老文件只留最小挂载，自定义逻辑放 `src/renderer/src/custom/`。
- UI 尺寸/颜色必须来自 Obsidian CDP 实测，不猜 CSS。
- 验证：ESLint（改动文件）+ `node _tools/check-imports.mjs`；`tsc` 不作为唯一闸门。
- 文档：Obsidian 项目库的 `00.索引-分层读取.md` 是入口；改完运行 `build_index.mjs`。

## 许可证与归属

- 上游代码与界面设计归 Mikael Finstad 及贡献者所有，GPL-2.0-only。
- 本项目仅自用，不对外分发；如未来分发，必须继续以 GPL-2.0 提供源码，并更换名称/图标、注明「基于 mifi/lossless-cut 修改」。
