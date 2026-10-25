import { basename, dirname, join, normalize } from '../util/path';

const fs = window.require('node:fs/promises');
// 注意：renderer 里 require('electron').shell.trashItem 会报 Failed to create FileOperation instance
// 必须走 @electron/remote，且路径要先 normalize 成反斜杠（否则 Failed to parse path）
const { shell } = window.require('@electron/remote');

export type VaultMutation =
  | { kind: 'create-folder', path: string }
  | { kind: 'rename', oldPath: string, newPath: string, isDirectory: boolean }
  | { kind: 'move', oldPath: string, newPath: string, isDirectory: boolean }
  | { kind: 'trash', path: string, isDirectory: boolean };

export type EntryNameError = 'empty' | 'invalid' | 'exists';

// Windows 文件名不允许的控制字符（\u0000-\u001F）
// eslint-disable-next-line no-control-regex
const INVALID_NAME_CHARS = /[<>:"/\\|?*\u0000-\u001F]/u;

export function validateEntryName(name: string): EntryNameError | undefined {
  const trimmed = name.trim();
  if (trimmed === '') return 'empty';
  if (trimmed === '.' || trimmed === '..') return 'invalid';
  if (INVALID_NAME_CHARS.test(trimmed)) return 'invalid';
  if (/[. ]$/u.test(trimmed)) return 'invalid';
  return undefined;
}

export async function pathExists(path: string) {
  try {
    await fs.access(path);
    return true;
  } catch {
    return false;
  }
}

export async function createFolder(parentDir: string, name: string) {
  const target = join(parentDir, name);
  if (await pathExists(target)) throw new Error('exists');
  await fs.mkdir(target);
  return target;
}

/** 新建文件夹时用 Obsidian 同款默认名；重名就追加 2、3… */
export async function createUniqueFolder(parentDir: string, preferredName: string) {
  let name = preferredName;
  let index = 2;
  while (await pathExists(join(parentDir, name))) {
    name = `${preferredName} ${index}`;
    index += 1;
  }
  return createFolder(parentDir, name);
}

export async function renameEntry(entryPath: string, newName: string) {
  const target = join(dirname(entryPath), newName);
  if (target.toLowerCase() === entryPath.toLowerCase()) return entryPath;
  if (await pathExists(target)) throw new Error('exists');
  await fs.rename(entryPath, target);
  return target;
}

export async function moveEntry(entryPath: string, targetDir: string) {
  const normalizedTarget = targetDir.replaceAll('/', '\\').replace(/\\+$/u, '');
  const normalizedParent = dirname(entryPath).replaceAll('/', '\\').replace(/\\+$/u, '');
  if (normalizedParent.toLowerCase() === normalizedTarget.toLowerCase()) return undefined;
  const target = join(targetDir, basename(entryPath));
  if (await pathExists(target)) throw new Error('exists');
  try {
    await fs.rename(entryPath, target);
  } catch (error) {
    // 跨盘移动 rename 会抛 EXDEV，退回 copy + delete
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
    await fs.cp(entryPath, target, { recursive: true, errorOnExist: true });
    await fs.rm(entryPath, { recursive: true, force: true });
  }
  return target;
}

export async function trashEntry(entryPath: string) {
  await shell.trashItem(normalize(entryPath));
}

export async function getEntrySize(entryPath: string) {
  const stats = await fs.stat(entryPath);
  return stats.isDirectory() ? undefined : stats.size;
}

export async function getEntryInfo(entryPath: string) {
  const stats = await fs.stat(entryPath);
  return { size: stats.isDirectory() ? 0 : stats.size, isDirectory: stats.isDirectory() };
}

export function showEntryInFolder(entryPath: string) {
  shell.showItemInFolder(normalize(entryPath));
}

export async function copyEntryPath(entryPath: string) {
  await navigator.clipboard.writeText(entryPath);
}

export function isSameOrInsidePath(parentPath: string, candidatePath: string) {
  const parent = parentPath.replaceAll('/', '\\').replace(/\\+$/u, '').toLowerCase();
  const candidate = candidatePath.replaceAll('/', '\\').replace(/\\+$/u, '').toLowerCase();
  if (parent === candidate) return true;
  return candidate.startsWith(`${parent}\\`);
}

export function remapEntryPath(path: string | undefined, oldPath: string, newPath: string, isDirectory: boolean) {
  if (path == null) return path;
  const pathNorm = path.replaceAll('/', '\\');
  const oldNorm = oldPath.replaceAll('/', '\\').replace(/\\+$/u, '');
  if (pathNorm.toLowerCase() === oldNorm.toLowerCase()) return newPath;
  if (!isDirectory) return path;
  if (pathNorm.toLowerCase().startsWith(`${oldNorm.toLowerCase()}\\`)) {
    return `${newPath}${pathNorm.slice(oldNorm.length)}`;
  }
  return path;
}
