import type { PlatformPath } from 'node:path';

// All renderer access to node's path module goes through here,
// so that it can later be replaced (e.g. by a pure JS implementation or IPC)
const path: PlatformPath = window.require('node:path');

export const { basename, dirname, extname, isAbsolute, join, normalize, parse, resolve, sep } = path;

// 当前素材库根不在时，用它从文件列表反推公共目录（根目录文件只显示文件名）
export function getCommonDir(paths: string[]) {
  if (paths.length === 0) return '';
  const dirs = paths.map((p) => dirname(p).split(/[\\/]/u));
  const first = dirs[0]!;
  const common: string[] = [];
  for (const [i, segment] of first.entries()) {
    if (dirs.every((d) => d[i] === segment)) common.push(segment);
    else break;
  }
  return common.join('\\');
}
