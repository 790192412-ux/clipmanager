import { join } from '../util/path';

const { readdir } = window.require('node:fs/promises');

// 目录树只收媒体和图片；LosslessCut 同时支持视频和音频。
const MEDIA_EXTENSIONS = new Set([
  // video
  'mp4', 'm4v', 'mkv', 'mov', 'avi', 'webm', 'flv', 'wmv', 'mpg', 'mpeg', 'm2v',
  'ts', 'm2ts', 'mts', 'vob', 'ogv', '3gp', '3g2', 'mxf', 'dv', 'rm', 'rmvb', 'asf', 'f4v', 'divx',
  // audio
  'mp3', 'wav', 'aac', 'flac', 'm4a', 'ogg', 'opus', 'wma', 'aiff', 'aif', 'alac', 'ac3', 'dts',
]);

// 第 40 轮：图片浏览。只收 Chromium 能直接显示的格式。
export const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif']);

const SKIP_DIR_NAMES = new Set(['$RECYCLE.BIN', 'System Volume Information']);
const MAX_DIRS = 3000;
const MAX_FILES = 5000;
const MAX_DEPTH = 32;

export interface VaultEntries {
  folders: string[];
  /** 视频/音频（转换、合并、封装只处理这些） */
  files: string[];
  /** 图片（只用于目录树和图片查看器） */
  images: string[];
  truncated: boolean;
}

const compareName = (a: string, b: string) => a.localeCompare(b, 'en-US', { numeric: true });

export function isImagePath(path: string) {
  const dot = path.lastIndexOf('.');
  if (dot <= 0 || dot === path.length - 1) return false;
  return IMAGE_EXTENSIONS.has(path.slice(dot + 1).toLowerCase());
}

function isMediaFile(name: string) {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return false;
  return MEDIA_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

function isImageFile(name: string) {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return false;
  return IMAGE_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

/** 递归列当前仓库：所有文件夹（含空文件夹）+ 视频/音频文件。
 *  跳过隐藏目录（.git / .obsidian / .trash …）和系统目录；不跟随符号链接。
 *  超过安全阀时返回 truncated=true，由界面提示「只显示部分」。 */
export async function listVaultEntries(root: string): Promise<VaultEntries> {
  const folders: string[] = [];
  const files: string[] = [];
  const images: string[] = [];
  let truncated = false;

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > MAX_DEPTH) {
      truncated = true;
      return;
    }

    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (!entry.name.startsWith('.') && !entry.isSymbolicLink()) {
        const absPath = join(dir, entry.name);

        if (entry.isDirectory()) {
          if (!SKIP_DIR_NAMES.has(entry.name)) {
            if (folders.length >= MAX_DIRS) {
              truncated = true;
            } else {
              folders.push(absPath);
              await walk(absPath, depth + 1);
            }
          }
        } else if (entry.isFile()) {
          if (isMediaFile(entry.name)) {
            if (files.length >= MAX_FILES) {
              truncated = true;
            } else {
              files.push(absPath);
            }
          } else if (isImageFile(entry.name)) {
            if (images.length >= MAX_FILES) {
              truncated = true;
            } else {
              images.push(absPath);
            }
          }
        }
      }
    }
  }

  await walk(root, 0);
  folders.sort(compareName);
  files.sort(compareName);
  images.sort(compareName);
  return { folders, files, images, truncated };
}
