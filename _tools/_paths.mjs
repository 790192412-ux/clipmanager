// 共享路径解析 —— _tools/ 下的探针与工具脚本统一从这里取路径，脚本本身不再写任何本机绝对路径。
// 仓库根 = 本文件所在目录的上一级（与当前工作目录无关），所以换机器/换盘符都不用改代码。
//
// 三个外部依赖可用环境变量覆盖（都有合理默认值，默认值不含任何个人信息）：
//   OBSIDIAN_EXE      Obsidian.exe 路径        默认 C:\Program Files\Obsidian\Obsidian.exe
//   OBSIDIAN_ASAR     obsidian.asar 路径       默认 <OBSIDIAN_EXE 同级>\resources\obsidian.asar
//   OBS_PROBE_VAULTS  探针用的临时 vault 名    默认示例值 VaultA,VaultB（逗号分隔）
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 拼仓库内路径：repoPath('_logs', 'x.log') */
export const repoPath = (...parts) => path.join(REPO, ...parts);

/** Obsidian 安装位置（探针脚本用），可用 OBSIDIAN_EXE 覆盖 */
export const OBSIDIAN_EXE = process.env.OBSIDIAN_EXE ?? 'C:\\Program Files\\Obsidian\\Obsidian.exe';

/** Obsidian 安装目录内的 resources\obsidian.asar，可用 OBSIDIAN_ASAR 覆盖 */
export const OBSIDIAN_ASAR =
  process.env.OBSIDIAN_ASAR ?? path.join(path.dirname(OBSIDIAN_EXE), 'resources', 'obsidian.asar');

/** 探针启动的临时 vault 名列表（示例值，可用 OBS_PROBE_VAULTS 覆盖） */
export function probeVaultNames() {
  return (process.env.OBS_PROBE_VAULTS ?? 'VaultA,VaultB')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
