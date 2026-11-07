import type { ReactNode } from 'react';
import { useMemo } from 'react';

import { basename, dirname } from '../util/path';
import { isSameOrInsidePath } from './vaultFs';

function trimSlashes(value: string) {
  return value.replace(/[\\/]+$/u, '');
}

/** 第 52 轮：Obsidian 式路径面包屑（目录 muted + 文件名正文色），避免和标签页只显示文件名重复。 */
export default function PathBreadcrumb({ filePath, rootDir, extra }: {
  filePath: string,
  rootDir?: string | undefined,
  extra?: ReactNode,
}) {
  const { dirText, name } = useMemo(() => {
    const dir = dirname(filePath);
    const absoluteDir = trimSlashes(dir);
    const root = rootDir != null ? trimSlashes(rootDir) : undefined;
    const insideRoot = root != null && isSameOrInsidePath(root, absoluteDir);
    // 根目录文件不重复显示库文件夹；子目录仍显示末级目录
    const relativeDir = insideRoot
      ? (absoluteDir.toLowerCase() === root.toLowerCase()
        ? ''
        : absoluteDir.slice(root.length).replace(/^[\\/]+/u, ''))
      : absoluteDir;
    const segments = relativeDir.split(/[\\/]+/u).filter(Boolean);
    const visibleSegments = segments.slice(-1);
    return {
      dirText: `${segments.length > visibleSegments.length ? '… / ' : ''}${visibleSegments.join(' / ')}`,
      name: basename(filePath) ?? filePath,
    };
  }, [filePath, rootDir]);

  return (
    <div className="main-panel-title" title={filePath}>
      {dirText !== '' && (
        <>
          <span className="main-panel-title-dir-wrap">
            <span className="main-panel-title-dir">{dirText}</span>
          </span>
          <span className="main-panel-title-sep"> / </span>
        </>
      )}
      <span className="main-panel-title-name">{name}</span>
      {extra}
    </div>
  );
}
