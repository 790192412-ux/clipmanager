import { useCallback, useEffect, useRef, useState } from 'react';

import type { SessionTab } from '../custom/TabStrip';
import type { BatchFile } from '../types';
import { dirname } from '../util/path';

const SESSION_KEY = 'lc-session';
const RECENT_DIRS_KEY = 'lc-recent-dirs';
const MAX_RECENT_DIRS = 8;

export interface StartupSession { dir?: string, open?: string }

function readStartupSession(): StartupSession | undefined {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { dir?: unknown, open?: unknown, files?: unknown };
    // 兼容旧格式（{ files: [...] }）
    const legacyDir = Array.isArray(parsed.files) && typeof parsed.files[0] === 'string' ? dirname(parsed.files[0]) : undefined;
    const dir = typeof parsed.dir === 'string' ? parsed.dir : legacyDir;
    const open = typeof parsed.open === 'string' ? parsed.open : undefined;
    if (!dir && !open) return undefined;
    return { dir, open };
  } catch {
    return undefined;
  }
}

function readRecentDirs(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_DIRS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function persistRecentDirs(dirs: string[]) {
  try {
    localStorage.setItem(RECENT_DIRS_KEY, JSON.stringify(dirs));
  } catch {
    // 忽略存储失败
  }
}

export default function useSessionPersistence({ filePath, currentVaultDir, batchFiles }: {
  filePath: string | undefined,
  currentVaultDir: string | undefined,
  batchFiles: BatchFile[],
}) {
  // P1.7：本次会话打开过的文件（中栏标签页）
  const [sessionTabs, setSessionTabs] = useState<SessionTab[]>([]);
  const [recentDirs, setRecentDirs] = useState<string[]>(readRecentDirs);
  // 上次启动留下的工作区（undefined = 首次启动 → 弹管理仓库）
  const [startupSession] = useState(readStartupSession);
  // 首次挂载时 currentVaultDir/filePath 还是空的，不能立刻把上次会话清掉（启动恢复会晚一步）
  const hadVaultSessionRef = useRef(false);

  // 记住最近打开的文件夹（左栏底部的库切换菜单用）
  useEffect(() => {
    const dir = currentVaultDir ?? (filePath ? dirname(filePath) : undefined);
    if (dir == null) return;
    // localStorage 里的最近目录要跟着当前工作区同步，属于外部系统同步，保留 effect
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecentDirs((prev) => {
      // 已有仓库：切换只换当前目录，绝不改变列表顺序
      if (prev.includes(dir)) return prev;
      // 新仓库：置顶，保留最多 8 条（满了挤掉最旧的一条）
      const next = [dir, ...prev].slice(0, MAX_RECENT_DIRS);
      persistRecentDirs(next);
      return next;
    });
  }, [currentVaultDir, filePath]);

  // P1.22 记住工作区（下次启动用）：当前目录 + 当前文件；**不存整份列表**（旧版存了上千条，启动自己把自己卡住）
  useEffect(() => {
    try {
      const dir = currentVaultDir ?? (filePath ? dirname(filePath) : (batchFiles[0] ? dirname(batchFiles[0].path) : undefined));
      if (!dir && !filePath) {
        if (hadVaultSessionRef.current) localStorage.removeItem(SESSION_KEY);
        return;
      }
      hadVaultSessionRef.current = true;
      localStorage.setItem(SESSION_KEY, JSON.stringify({ dir, open: filePath }));
    } catch {
      // 忽略存储失败
    }
  }, [batchFiles, filePath, currentVaultDir]);

  // 库面板：只加入列表（不切换当前库）
  const addRecentDir = useCallback((dir: string) => {
    setRecentDirs((prev) => {
      if (prev.includes(dir)) return prev;
      const next = [dir, ...prev].slice(0, MAX_RECENT_DIRS);
      persistRecentDirs(next);
      return next;
    });
  }, []);

  // 管理仓库：拖动排序后落盘（只改顺序，不切换当前库）
  const reorderRecentDirs = useCallback((dirs: string[]) => {
    setRecentDirs(dirs);
    persistRecentDirs(dirs);
  }, []);

  // 管理仓库：从最近列表里移除一条（只动 localStorage 的 lc-recent-dirs，不删任何文件）
  const removeRecentDir = useCallback((dir: string) => {
    setRecentDirs((prev) => {
      const next = prev.filter((d) => d !== dir);
      persistRecentDirs(next);
      return next;
    });
  }, []);

  return {
    sessionTabs,
    setSessionTabs,
    recentDirs,
    setRecentDirs,
    startupSession,
    addRecentDir,
    reorderRecentDirs,
    removeRecentDir,
  };
}
