# licenses/

这个目录放的是**随安装包一起分发的第三方许可与声明文件**，解压绿色版后位于
`<安装目录>\licenses\`，与 `ClipManager.exe` 同级。

- `FFmpeg-GPLv3.txt` — GNU General Public License v3 全文（取自 <https://www.gnu.org/licenses/gpl-3.0.txt>），适用于包内的 FFmpeg 二进制。
- `FFmpeg-BUILD-NOTICE.txt` — 说明包内 FFmpeg 的版本、GPLv3 构建参数、二进制来源、源码地址，以及"以独立程序形式随包分发"。

为什么在包里：ClipManager 本体是 **GPL-2.0-only**（见安装目录 `LICENSE`），
但它调用的是 **GPLv3 构建的 FFmpeg**；分发二进制时要同时满足两份许可的
"保留许可全文 + 声明来源"要求，所以把它们原样放进安装包，用户不装、不联网也能看到。
