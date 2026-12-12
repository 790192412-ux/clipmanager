# 本 fork 改了什么

- 名称：**ClipManager（剪辑素材管理器）**
- 基座：`mifi/lossless-cut` **3.70.1**（上游 `master` 快照）
- 许可证：**GPL-2.0-only**，`LICENSE` 原样保留
- 状态：**已与上游断连**（`origin` 只用于发布，不用于同步上游；无 `upstream`、无自动同步）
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
| 13 | 页头面包屑 / 轨道顺序 / 底栏对齐 / 导出设置模式 / 工作目录收口 | `custom/PathBreadcrumb.tsx`、`MainPanelHeader.tsx`、`Timeline.tsx`、`ExportConfirm.tsx`、`Settings.tsx` | 细节打磨；导出格式与工作目录一次设置长期沿用 |
| 14 | 关键帧跳转缓存修复 + 无关键帧回退 1 秒 | `hooks/useKeyframes.ts`、`App.tsx`、`util/constants.ts` | 旧缓存导致 seek 后大跳；现在只信当前窗口，找不到关键帧按 1 秒走 |
| 15 | 左栏区域拖拽/键盘 + 右栏合并 + 撤销 + 中间视觉 | `BatchFilesList.tsx`、`SegmentList.tsx`、`useSegments.tsx`、`lb-overrides.css` | 文件夹整棵子树可落、悬停展开；↑↓/Shift 连选；移除类可撤销 |
| 16 | 右栏操作/详情两页 + 选择模型 + I/O 草稿 | `custom/RightPanelHeader.tsx`、`RightPanelPlaceholder.tsx`、`App.tsx`、`SegmentList.tsx`、`useSegments.tsx` | 视频补详情页；默认不选中；无选中时 I/O 先记草稿（可先 O） |
| 17 | 启动与包体瘦身 | `package.json`、`electron.vite.config.ts`、`src/main/index.ts`、`src/renderer/src/{index,App}.tsx`、`_tools/bench-start.ps1` | asar 437→25 MB；dist 0.94→0.53 GB；启动分段打点；dev 热启动 3.7s |
| 18 | 标记草稿 + 左栏/拖拽 + 旧件统一 | `App.tsx`、`Timeline.tsx`、`SegmentList.tsx`、`useSegments.tsx`、`BatchFilesList.tsx`、`custom/LbMenu.tsx`、`TitleTooltip.tsx`、`swal-overrides.css` | I/O 首点可见、Esc 连续标记、刷新按钮、`.mp4`、拖拽 2s/空白回根、Obsidian Toast/菜单/选择框/tooltip |
| 19 | dev 启动专项 + VBS 自动模式 | `electron.vite.config.ts`、`package.json`、`ClipManager-dev.vbs`、`_tools/lc-cdp.mjs` | 关 sourcemap；只改 UI 时自动走 rendererOnly；改 main 时自动完整重建；CDP 支持成品页 |
| 20 | 拆 App.tsx（第一批） | `hooks/useSessionPersistence.ts`、`hooks/useVaultController.ts`、`util/rendererMark.ts` | 会话/最近目录/启动恢复/切库/回收站移出 App；App 3976→3709 行，行为不变 |
| 21 | 拆 App.tsx（第二批） | `hooks/useRemuxController.ts`、`useCleanupFiles.ts`、`useExportFileNames.ts`、`useConcatController.ts`、`useExportController.ts`、`util/appEvents.ts` | remux/清理/文件名/合并/导出移出 App；App 3709→3317 行，行为不变 |
| 22 | 拆 App.tsx（第三批） | `hooks/useBatchNavigation.ts`、`useMediaLoader.ts`、`useFileOpenActions.ts` | 左栏导航、loadMedia、文件打开移出 App；App 3317→2975 行，行为不变 |
| 23 | 拆 App.tsx（渲染/截图） | `custom/RightPanelBody.tsx`、`hooks/useSnapshotActions.tsx` | 右栏内容和截图/抽帧移出 App；App 2975→2878 行，行为不变 |
| 24 | 导出名保留中文标点 | `src/renderer/src/util/filenamify.ts`、`util/filenamify.test.ts`、`util.ts` | 白名单清洗改按平台黑名单 + 全角映射；`（死1）「」` 原样、`/`→`／`；151→157 tests |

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
- 本项目以 **GPL-2.0-only** 开源，源码：<https://github.com/790192412-ux/clipmanager>；版权与第三方组件见 `NOTICE.md`。
- 任何人分发本项目（含二进制）时须：① 提供对应源码；② 保留版权与许可证声明；③ 注明「基于 mifi/lossless-cut 修改」；不得使用 LosslessCut 的名称/图标冒充官方版。
