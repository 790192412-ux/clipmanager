# NOTICE

## 本项目

- 名称：**ClipManager（剪辑素材管理器）**
- 版权：© 2026 梦生
- 许可证：**GPL-2.0-only**（全文见 `LICENSE`）
- 源码：<https://github.com/790192412-ux/clipmanager>

## 上游

- 上游项目：[mifi/lossless-cut](https://github.com/mifi/lossless-cut)，基座版本 **3.70.1**
- 上游版权：© 2016-2026 Mikael Finstad 及贡献者
- 上游许可证：**GPL-2.0-only**

## 修改说明

本项目基于 LosslessCut 3.70.1 修改而来：更换名称与图标、重做界面与本地素材库（文件树/标签页/片段预命名/工程格式 `.cmproj`），并移除了上游的联网与发布链路。逐项改动见 `CUSTOM.md`。

LosslessCut 的名称、原始图标与官网视觉归原作者所有；本项目**不是** LosslessCut 官方版本。

## 第三方组件

- **Electron** — MIT License
- **Chromium** — BSD 等（完整许可见安装包内 `LICENSES.chromium.html`）
- **FFmpeg 8.1.3** — 本项目使用 **GPLv3 构建**（`--enable-gpl --enable-version3`），随包以独立二进制分发
  - 源码：<https://ffmpeg.org> 与 <https://github.com/BtbN/FFmpeg-Builds>
- 其余 npm 依赖的许可证见各自包内的 `LICENSE` 文件
